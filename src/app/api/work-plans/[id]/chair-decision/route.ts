import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";

const ACTION_TO_STATUS: Record<string, "APPROVED" | "CHANGES_REQUESTED" | "REJECTED"> = {
    approve: "APPROVED",
    approved: "APPROVED",
    request_changes: "CHANGES_REQUESTED",
    changes_requested: "CHANGES_REQUESTED",
    reject: "REJECTED",
    rejected: "REJECTED",
};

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
            select: { id: true, title: true, status: true, departmentId: true },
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
            },
            req,
        });

        return NextResponse.json({ ok: true, plan: updated });
    } catch (err) {
        logger.error("API/work-plans/[id]/chair-decision", "POST error:", err);
        return NextResponse.json({ error: "Failed to record chair decision" }, { status: 500 });
    }
}
