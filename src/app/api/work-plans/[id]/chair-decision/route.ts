import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";

const ACTION_TO_STATUS: Record<string, "APPROVED" | "CHANGES_REQUESTED" | "REJECTED"> = {
    approve: "APPROVED",
    approved: "APPROVED",
    request_changes: "CHANGES_REQUESTED",
    changes_requested: "CHANGES_REQUESTED",
    reject: "REJECTED",
    rejected: "REJECTED",
};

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

    // فقط رئيس المجلس أو SUPER_ADMIN يمكنهم اتخاذ القرار النهائي (isSystemOwner / roleLevel <= 1)
    const isChair = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;
    if (!isChair) {
        return NextResponse.json({ error: "Forbidden: only Board Chair or SUPER_ADMIN can make final decision" }, { status: 403 });
    }

    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const rawAction = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";
        const nextStatus = ACTION_TO_STATUS[rawAction];

        if (!nextStatus) {
            return NextResponse.json(
                { error: "Invalid action. Allowed: approve, request_changes, reject" },
                { status: 400 }
            );
        }

        const chairNotes =
            typeof body?.chairNotes === "string" ? body.chairNotes.trim().slice(0, 2000) : null;

        const plan = await prisma.workPlan.findUnique({
            where: { id },
            select: { id: true, title: true, status: true, departmentId: true, unitId: true },
        });
        if (!plan) {
            return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
        }

        if (plan.status !== "PENDING_CHAIR_APPROVAL") {
            return NextResponse.json(
                { error: `Cannot make chair decision on work plan with status "${plan.status}". Expected PENDING_CHAIR_APPROVAL` },
                { status: 400 }
            );
        }

        const updated = await prisma.workPlan.update({
            where: { id },
            data: {
                status: nextStatus,
                chairApprovedAt: new Date(),
                chairApprovedById: ctx.id,
                chairNotes,
            },
            include: {
                department: { select: { id: true, nameAr: true, nameNl: true, nameEn: true } },
                createdBy: { select: { id: true, name: true, email: true } },
                votes: {
                    orderBy: { createdAt: "asc" },
                    include: { user: { select: { id: true, name: true, email: true } } },
                },
            },
        });

        // Loop 1: عند APPROVED، إنشاء مهام تنفيذية أولية تلقائياً
        let spawnResult: { created: number; tasks: any[] } | null = null;
        if (nextStatus === "APPROVED") {
            const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
            spawnResult = await spawnTasksForPlan({
                planId: id,
                unitId: plan.unitId,
                createdBy: ctx.id,
                locale,
            });
        }

        // Loop 2: إشعار صاحب المكتب (صاحب الخطة) عند اتخاذ قرار الرئيس (APPROVED / CHANGES_REQUESTED)
        if (nextStatus === "APPROVED" || nextStatus === "CHANGES_REQUESTED") {
            const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
            const planOwner = await prisma.user.findUnique({
                where: { id: plan.createdById },
                select: { id: true, name: true },
            });
            if (planOwner) {
                const decisionTitle =
                    nextStatus === "APPROVED"
                        ? getApiMessage(locale, "notification.workPlanApprovedByChair")
                        : getApiMessage(locale, "notification.workPlanChangesRequested");
                const decisionMessage =
                    nextStatus === "APPROVED"
                        ? getApiMessage(locale, "notification.workPlanApprovedByChairMessage", { title: plan.title })
                        : getApiMessage(locale, "notification.workPlanChangesRequestedMessage", { title: plan.title });
                await prisma.notification.create({
                    data: {
                        userId: planOwner.id,
                        title: decisionTitle,
                        message: decisionMessage,
                        link: `/dashboard/v2/offices/${plan.unitId || "all"}`,
                    },
                }).catch(() => { });
            }
        }

        await recordAuditLog({
            userId: ctx.id,
            action: "work_plan.chair_decision",
            targetTable: "WorkPlan",
            targetId: updated.id,
            details: {
                title: updated.title,
                from: plan.status,
                to: nextStatus,
                chairApprovedAt: updated.chairApprovedAt,
                chairApprovedById: ctx.id,
                chairNotes: chairNotes || null,
                tasksSpawned: spawnResult ? spawnResult.created : 0,
            },
            req,
        });

        return NextResponse.json({ ok: true, plan: updated, tasksSpawned: spawnResult });
    } catch (err) {
        logger.error("API/work-plans/[id]/chair-decision", "POST error:", err);
        return NextResponse.json({ error: "Failed to record chair decision" }, { status: 500 });
    }
}
