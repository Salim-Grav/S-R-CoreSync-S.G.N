import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";
import { canAssignTasksForUnit, getUserUnitAccess } from "@/lib/org-structure";

/** مهام تنفيذية أولية تُنشأ تلقائياً عند اعتماد خطة العمل (Loop 1) */
const DEFAULT_SPAWN_TASKS: Array<{ title: string; description?: string; priority: "low" | "medium" | "high" }> = [
    { title: "بدء التنفيذ", description: "البدء في تنفيذ بنود خطة العمل المعتمدة", priority: "high" },
    { title: "متابعة التقدم", description: "متابعة تقدم المهام وتحديث حالة الإنجاز أولاً بأول", priority: "medium" },
    { title: "إعداد التقرير الختامي", description: "إعداد تقرير نهائي عن نتائج تنفيذ خطة العمل", priority: "medium" },
];

async function spawnTasksForPlan({
    planId,
    unitId,
    createdBy,
    locale,
}: {
    planId: string;
    unitId: string | null;
    createdBy: string;
    locale: string;
}) {
    const plan = await prisma.workPlan.findUnique({
        where: { id: planId },
        select: { id: true, title: true, unitId: true, departmentId: true },
    });
    if (!plan) return { created: 0, tasks: [] as any[] };

    const targetUnitId = unitId != null ? unitId : (plan.unitId ?? null);
    const existingTasks = await prisma.task.count({ where: { planId } });
    if (existingTasks > 0) return { created: 0, tasks: [] };

    const created: any[] = [];
    for (const t of DEFAULT_SPAWN_TASKS) {
        const task = await prisma.task.create({
            data: {
                planId,
                unitId: targetUnitId,
                title: t.title,
                description: t.description,
                status: "todo",
                priority: t.priority,
                createdBy,
                reminderLevel: 0,
            },
        });
        created.push(task);

        // إشعار للمُنشئ (رئيس المجلس) بأن المهام تم إنشاؤها
        await prisma.notification.create({
            data: {
                userId: createdBy,
                title: getApiMessage(locale, "notification.tasksSpawned"),
                message: getApiMessage(locale, "notification.tasksSpawnedMessage", { title: plan.title }),
                link: `/dashboard/v2/offices/${targetUnitId || "all"}`,
            },
        }).catch(() => { });
    }

    await recordAuditLog({
        userId: createdBy,
        action: "work_plan.tasks_spawned",
        targetTable: "WorkPlan",
        targetId: planId,
        details: { planTitle: plan.title, unitId: targetUnitId, taskCount: created.length },
    });

    return { created: created.length, tasks: created };
}

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ctx = await getUserAuthContext(session.user.id);
    if (!ctx) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await getUserUnitAccess(ctx.id);
    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;

    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const unitId = typeof body?.unitId === "string" ? body.unitId.trim() || null : null;

        const plan = await prisma.workPlan.findUnique({
            where: { id },
            select: { id: true, title: true, status: true, unitId: true, departmentId: true },
        });
        if (!plan) {
            return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
        }

        // فقط من يملك صلاحية إسناد مهام للوحدة أو رئيس المجلس/SUPER_ADMIN
        const targetUnitId = unitId != null ? unitId : (plan.unitId ?? null);
        const unitAllows = canAssignTasksForUnit(ctx, access, targetUnitId);
        if (!isTop && !unitAllows) {
            return NextResponse.json({ error: "Forbidden: cannot spawn tasks for this unit" }, { status: 403 });
        }

        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        const result = await spawnTasksForPlan({
            planId: id,
            unitId: targetUnitId,
            createdBy: ctx.id,
            locale,
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "work_plan.spawn_tasks",
            targetTable: "WorkPlan",
            targetId: id,
            details: { planTitle: plan.title, unitId: targetUnitId, taskCount: result.created },
            req,
        });

        return NextResponse.json({ ok: true, ...result });
    } catch (err) {
        logger.error("API/work-plans/[id]/spawn-tasks", "POST error:", err);
        return NextResponse.json({ error: "Failed to spawn tasks" }, { status: 500 });
    }
}
