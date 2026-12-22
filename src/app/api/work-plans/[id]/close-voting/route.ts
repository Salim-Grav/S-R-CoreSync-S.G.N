import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";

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

    // فقط أعضاء مجلس الإدارة يمكنهم إغلاق التصويت (isSystemOwner / roleLevel <= 1 / canManageDepartmentMembers)
    const isBoardMember = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1 || Boolean(ctx.flags?.canManageDepartmentMembers);
    if (!isBoardMember) {
        return NextResponse.json({ error: "Forbidden: only board members can close voting" }, { status: 403 });
    }

    try {
        const { id } = await params;

        const plan = await prisma.workPlan.findUnique({
            where: { id },
            select: { id: true, title: true, status: true, departmentId: true },
        });
        if (!plan) {
            return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
        }

        if (plan.status !== "BOARD_VOTING") {
            return NextResponse.json(
                { error: `Cannot close voting on work plan with status "${plan.status}". Expected BOARD_VOTING` },
                { status: 400 }
            );
        }

        // حساب ملخص الأصوات
        const votes = await prisma.workPlanVote.findMany({
            where: { workPlanId: id },
            select: { vote: true, userId: true },
        });

        const summary = votes.reduce(
            (acc, v) => {
                acc[v.vote] = (acc[v.vote] || 0) + 1;
                return acc;
            },
            {} as Record<string, number>
        );

        const totalVoters = votes.length;

        const updated = await prisma.workPlan.update({
            where: { id },
            data: {
                status: "PENDING_CHAIR_APPROVAL",
                votingClosedAt: new Date(),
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

        await recordAuditLog({
            userId: ctx.id,
            action: "work_plan.close_voting",
            targetTable: "WorkPlan",
            targetId: updated.id,
            details: {
                title: updated.title,
                from: plan.status,
                to: "PENDING_CHAIR_APPROVAL",
                votingClosedAt: updated.votingClosedAt,
                totalVoters,
                summary,
            },
            req,
        });

        return NextResponse.json({
            ok: true,
            plan: updated,
            voteSummary: {
                totalVoters,
                approve: summary.APPROVE || 0,
                reject: summary.REJECT || 0,
                abstain: summary.ABSTAIN || 0,
            },
        });
    } catch (err) {
        logger.error("API/work-plans/[id]/close-voting", "POST error:", err);
        return NextResponse.json({ error: "Failed to close voting" }, { status: 500 });
    }
}
