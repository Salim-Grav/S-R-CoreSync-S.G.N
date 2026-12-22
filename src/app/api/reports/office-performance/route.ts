import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";
import { canReadOfficeReports } from "@/lib/org-structure";
import { getUserUnitAccess } from "@/lib/org-structure";

/**
 * GET /api/reports/office-performance?unitId=...
 * تقرير أداء المكتب: خطط العمل، المهام، المتطوعين، طلبات التطوع.
 * محمي بصلاحية canReadOfficeReports أو أن يكون المستخدم رئيس المكتب المعني.
 */
export async function GET(req: NextRequest) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const access = await getUserUnitAccess(ctx.id);
    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;

    const { searchParams } = new URL(req.url);
    const unitId = searchParams.get("unitId");
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";

    if (!unitId) {
        return NextResponse.json({ error: "unitId is required" }, { status: 400 });
    }

    // التحقق من الصلاحية: مدير عام، أو رئيس المكتب، أو من يملك صلاحية قراءة تقارير المكاتب
    const canRead = isTop || canReadOfficeReports(ctx, access);
    if (!canRead) {
        return NextResponse.json({ error: "Forbidden: cannot read office reports" }, { status: 403 });
    }

    const now = new Date();
    const VOTING_SLA_HOURS = 72;

    // جلب خطط العمل للوحدة
    const workPlans = await prisma.workPlan.findMany({
        where: { unitId },
        include: {
            tasks: {
                select: { id: true, status: true, dueDate: true },
            },
        },
    });

    // إحصائيات الخطط
    const plansByStatus: Record<string, number> = {};
    let totalPlans = 0;
    let totalTasks = 0;
    let completedTasks = 0;
    let overdueTasks = 0;

    for (const plan of workPlans) {
        totalPlans++;
        const status = plan.status;
        plansByStatus[status] = (plansByStatus[status] || 0) + 1;

        for (const task of plan.tasks) {
            totalTasks++;
            if (task.status === "done") completedTasks++;
            if (task.status !== "done" && task.dueDate && new Date(task.dueDate) < now) overdueTasks++;
        }
    }

    const completionPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    // طلبات التطوع للوحدة
    const volunteerRequests = await prisma.volunteerRequest.findMany({
        where: { unitId },
        select: { id: true, status: true, createdAt: true },
    });

    const requestsByStatus: Record<string, number> = {};
    for (const r of volunteerRequests) {
        requestsByStatus[r.status] = (requestsByStatus[r.status] || 0) + 1;
    }

    // المتطوعون النشطون للوحدة
    const activeVolunteers = await prisma.unitAssignment.count({
        where: { unitId, targetType: "volunteer", status: "active" },
    });

    // العقود المولدة
    const contracts = await prisma.volunteerContract.findMany({
        where: { volunteerRequest: { unitId } },
        select: { id: true, status: true, createdAt: true },
    });

    const contractsByStatus: Record<string, number> = {};
    for (const c of contracts) {
        contractsByStatus[c.status] = (contractsByStatus[c.status] || 0) + 1;
    }

    await recordAuditLog({
        userId: ctx.id,
        action: "office_report.view",
        targetTable: "OrganizationalUnit",
        targetId: unitId,
        details: { unitId, locale },
        req,
    });

    return NextResponse.json({
        unitId,
        generatedAt: now.toISOString(),
        plans: {
            total: totalPlans,
            byStatus: plansByStatus,
        },
        tasks: {
            total: totalTasks,
            completed: completedTasks,
            overdue: overdueTasks,
            completionPercent,
        },
        volunteerRequests: {
            total: volunteerRequests.length,
            byStatus: requestsByStatus,
        },
        volunteers: {
            active: activeVolunteers,
        },
        contracts: {
            total: contracts.length,
            byStatus: contractsByStatus,
        },
    });
}
