import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";

const ALLOWED_FROM = ["DRAFT", "CHANGES_REQUESTED"] as const;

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

    try {
        const { id } = await params;

        const plan = await prisma.workPlan.findUnique({
            where: { id },
            include: { createdBy: { select: { id: true, email: true, name: true } } },
        });
        if (!plan) {
            return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
        }

        // فقط مسؤول المكتب صاحب الخطة أو الإدارة (isSystemOwner / roleLevel <= 1 / canCreateWorkPlans)
        const isOwner = plan.createdById === ctx.id;
        const isAdmin = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;
        const canCreate = Boolean(ctx.flags?.canCreateWorkPlans);
        const sameDept = plan.departmentId === ctx.departmentId;

        if (!isOwner && !isAdmin && !(canCreate && sameDept)) {
            return NextResponse.json({ error: "Forbidden: only the plan owner or management can submit" }, { status: 403 });
        }

        if (!ALLOWED_FROM.includes(plan.status as any)) {
            return NextResponse.json(
                { error: `Cannot submit from status "${plan.status}". Allowed: DRAFT, CHANGES_REQUESTED` },
                { status: 400 }
            );
        }

        const updated = await prisma.workPlan.update({
            where: { id },
            data: {
                status: "BOARD_VOTING",
                submittedAt: new Date(),
            },
            include: {
                department: { select: { id: true, nameAr: true, nameNl: true, nameEn: true } },
                createdBy: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "work_plan.submit",
            targetTable: "WorkPlan",
            targetId: updated.id,
            details: { title: updated.title, from: plan.status, to: "BOARD_VOTING", submittedAt: updated.submittedAt },
            req,
        });

        return NextResponse.json({ ok: true, plan: updated });
    } catch (err) {
        logger.error("API/work-plans/[id]/submit", "POST error:", err);
        return NextResponse.json({ error: "Failed to submit work plan" }, { status: 500 });
    }
}
