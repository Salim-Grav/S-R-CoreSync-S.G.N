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

    const plans = await prisma.workPlan.findMany({
        where: {
            status: "BOARD_VOTING",
            submittedAt: { lt: slaCutoff },
        },
        select: {
            id: true,
            title: true,
            unitId: true,
            submittedAt: true,
        },
        include: {
            unit: { select: { nameAr: true, nameNl: true, nameEn: true, code: true } },
        },
        orderBy: { submittedAt: "asc" },
    });

    const result = plans.map((p) => {
        const hoursOverdue = Math.max(0, (now.getTime() - new Date(p.submittedAt!).getTime()) / (1000 * 60 * 60) - VOTING_SLA_HOURS);
        const officeName = p.unit?.nameAr || p.unit?.nameNl || p.unit?.nameEn || p.unit?.code || "غير محدد";
        return {
            id: p.id,
            title: p.title,
            officeName,
            unitId: p.unitId,
            status: "BOARD_VOTING",
            submittedAt: p.submittedAt?.toISOString() ?? null,
            hoursOverdue,
        };
    });

    await recordAuditLog({
        userId: ctx.id,
        action: "sla_monitor.voting_plans.view",
        targetTable: "WorkPlan",
        details: { count: result.length },
        req,
    });

    return NextResponse.json(result);
}
