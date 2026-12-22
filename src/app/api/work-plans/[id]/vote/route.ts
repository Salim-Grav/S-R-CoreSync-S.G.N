import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";

const VALID_VOTES = ["APPROVE", "REJECT", "ABSTAIN"] as const;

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

    // فقط أعضاء مجلس الإدارة يمكنهم التصويت (isSystemOwner / roleLevel <= 1 / canManageDepartmentMembers)
    const isBoardMember = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1 || Boolean(ctx.flags?.canManageDepartmentMembers);
    if (!isBoardMember) {
        return NextResponse.json({ error: "Forbidden: only board members can vote" }, { status: 403 });
    }

    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const rawVote = typeof body?.vote === "string" ? body.vote.trim().toUpperCase() : "";
        const comment = typeof body?.comment === "string" ? body.comment.trim().slice(0, 1000) : null;

        if (!VALID_VOTES.includes(rawVote as any)) {
            return NextResponse.json(
                { error: `Invalid vote. Allowed: ${VALID_VOTES.join(", ")}` },
                { status: 400 }
            );
        }

        const plan = await prisma.workPlan.findUnique({
            where: { id },
            select: { id: true, title: true, status: true, departmentId: true },
        });
        if (!plan) {
            return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
        }

        if (plan.status !== "BOARD_VOTING") {
            return NextResponse.json(
                { error: `Cannot vote on work plan with status "${plan.status}". Expected BOARD_VOTING` },
                { status: 400 }
            );
        }

        // منع التصويت المكرر: upsert على قيد فريد [workPlanId, userId]
        const vote = await prisma.workPlanVote.upsert({
            where: { workPlanId_userId: { workPlanId: id, userId: ctx.id } },
            update: {
                vote: rawVote,
                comment,
                updatedAt: new Date(),
            },
            create: {
                workPlanId: id,
                userId: ctx.id,
                vote: rawVote,
                comment,
            },
            include: {
                user: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "work_plan.vote",
            targetTable: "WorkPlanVote",
            targetId: vote.id,
            details: { workPlanId: id, workPlanTitle: plan.title, vote: rawVote, comment: comment || null },
            req,
        });

        return NextResponse.json({ ok: true, vote });
    } catch (err) {
        logger.error("API/work-plans/[id]/vote", "POST error:", err);
        return NextResponse.json({ error: "Failed to cast vote" }, { status: 500 });
    }
}
