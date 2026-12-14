import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { safeEqualStrings } from "@/lib/secure-secret";
import { DUE_SOON_WINDOW_MS, isDoneStatus } from "@/lib/work-scheduling";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PER_RUN = 200;

/**
 * تذكيرات جدولة المهام — تُستدعى من مهمة GitHub الساعية (sync.yml) بـCRON_SECRET.
 *
 * - مهمة مفتوحة يستحق تسليمها خلال ٤٨ ساعة ولم يُرسل لها تذكير ⇒ إشعار «اقترب موعد التسليم» (reminderLevel=1)
 * - مهمة مفتوحة تجاوزت موعدها ولم يُرسل لها تذكير تأخر ⇒ إشعار «متأخرة» (reminderLevel=2)
 *
 * الإشعار يذهب إلى المسند إليه (assignedTo)، وإن لم يوجد فإلى منشئ المهمة (createdBy).
 * كل مستوى يُرسل مرة واحدة فقط (reminderLevel يمنع التكرار).
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("x-cron-secret");
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const provided = [header, bearer].filter((s): s is string => !!s);
  const isAuthorized = !!secret && provided.some((p) => safeEqualStrings(p, secret));
  if (!isAuthorized) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const soon = new Date(now.getTime() + DUE_SOON_WINDOW_MS);
    const candidates: any[] = await prisma.task.findMany({
      where: {
        status: { not: "done" },
        dueDate: { not: null, lte: soon },
        reminderLevel: { lt: 2 },
      },
      orderBy: { dueDate: "asc" },
      take: MAX_PER_RUN,
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        assignedTo: true,
        createdBy: true,
        reminderLevel: true,
      },
    });

    let dueSoon = 0;
    let overdue = 0;
    let skipped = 0;
    let notifications = 0;

    for (const task of candidates as any[]) {
      if (!task.dueDate || isDoneStatus(task.status)) {
        skipped += 1;
        continue;
      }
      const dueMs = new Date(task.dueDate).getTime();
      const level = Number(task.reminderLevel) || 0;
      let nextLevel: number;
      let titleKey: string;
      let messageKey: string;

      if (dueMs < now.getTime()) {
        if (level >= 2) {
          skipped += 1;
          continue;
        }
        nextLevel = 2;
        titleKey = "notification.taskOverdue";
        messageKey = "notification.taskOverdueMessage";
      } else {
        if (level >= 1) {
          skipped += 1;
          continue;
        }
        nextLevel = 1;
        titleKey = "notification.taskDueSoon";
        messageKey = "notification.taskDueSoonMessage";
      }

      const recipient = task.assignedTo || task.createdBy || null;
      if (recipient) {
        await prisma.notification.create({
          data: {
            userId: recipient,
            title: getApiMessage("ar", titleKey),
            message: getApiMessage("ar", messageKey, { title: task.title }),
            link: "/dashboard/v2/tasks",
          },
        });
        notifications += 1;
      }
      await prisma.task.update({ where: { id: task.id }, data: { reminderLevel: nextLevel } });
      if (nextLevel === 2) overdue += 1;
      else dueSoon += 1;
    }

    return NextResponse.json({
      status: "ok",
      scanned: candidates.length,
      dueSoon,
      overdue,
      skipped,
      notifications,
    });
  } catch (error) {
    return NextResponse.json(
      { error: "task reminders failed", detail: String((error as Error)?.message || error).slice(0, 200) },
      { status: 500 }
    );
  }
}

export const GET = handle;
export const POST = handle;
