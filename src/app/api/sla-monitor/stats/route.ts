import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { canReadOfficeReports } from "@/lib/org-structure";
import { getUserUnitAccess } from "@/lib/org-structure";

const VOTING_SLA_HOURS = 72;

async function getAuthContext(req: NextRequest) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return null;
    const access = await getUserUnitAccess(ctx.id);
    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;
    const canRead = isTop || canReadOfficeReports(ctx, access);
    if (!canRead) return null;
    return { ctx, access };
}

export async function GET(req: NextRequest) {
    const auth = await getAuthContext(req);
    if (!auth) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { ctx } = auth;
    const now = new Date();
    const slaCutoff = new Date(now.getTime() - VOTING_SLA_HOURS * 60 * 60 * 1000);

    // خطط العمل في حالة BOARD_VOTING لأكثر من 72 ساعة
    const votingPlans = await prisma.workPlan.findMany({
        where: {
            status: "BOARD_VOTING",
            submittedAt: { lt: slaCutoff },
        },
        select: { id: true, title: true, unitId: true, submittedAt: true },
        include: {
            unit: { select: { nameAr: true, nameNl: true, nameEn: true, code: true } },
        },
    });

    // المهام المتأخرة (غير منتهية وتجاوز تاريخ الاستحقاق)
    const overdueTasks = await prisma.task.findMany({
        where: {
            status: { not: "done" },
            dueDate: { lt: now },
        },
        select: { id: true, title: true, unitId: true, assignedTo: true, dueDate: true },
        include: {
            unit: { select: { nameAr: true, nameNl: true, nameEn: true, code: true } },
            assignee: { select: { name: true } },
        },
    });

    const avgHoursOverdue =
        votingPlans.length > 0
            ? Math.round(
                votingPlans.reduce((sum, p) => {
                    const hours = (now.getTime() - new Date(p.submittedAt!).getTime()) / (1000 * 60 * 60);
                    return sum + Math.max(0, hours - VOTING_SLA_HOURS);
                }, 0) / votingPlans.length
            )
            : 0;

    const avgDaysOverdue =
        overdueTasks.length > 0
            ? Math.round(
                overdueTasks.reduce((sum, t) => {
                    const days = (now.getTime() - new Date(t.dueDate!).getTime()) / (1000 * 60 * 60 * 24);
                    return sum + Math.max(0, days);
                }, 0) / overdueTasks.length
            )
            : 0;

    await recordAuditLog({
        userId: ctx.id,
        action: "sla_monitor.view",
        targetTable: "WorkPlan",
        details: { votingPlans: votingPlans.length, overdueTasks: overdueTasks.length },
        req,
    });

    return NextResponse.json({
        votingPlans: votingPlans.length,
        overdueTasks: overdueTasks.length,
        avgHoursOverdue,
        avgDaysOverdue,
    });
}
