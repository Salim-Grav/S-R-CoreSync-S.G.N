import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";

function t(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
    return getApiMessage(locale, key, vars);
}

/**
 * POST /api/volunteer-requests/[id]/board-review
 * مجلس الإدارة / رئيس المجلس / SUPER_ADMIN ينقل الطلب من PENDING_BOARD إلى APPROVED أو REJECTED.
 * عند APPROVED: يُفعّل المتطوع ويربط بالمكتب (UnitAssignment) ويُسجّل في AuditLog.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
    // مجلس الإدارة أو القيادة أو SUPER_ADMIN فقط
    const isBoardApprover = Boolean(ctx.flags?.canManageDepartmentMembers) || isTop;
    if (!isBoardApprover) {
        return NextResponse.json({ error: "Forbidden: board approver only" }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const decision = body?.decision; // "approve" | "reject"
    const boardNotes = typeof body?.boardNotes === "string" ? body.boardNotes.trim() : undefined;

    if (!decision || !["approve", "reject"].includes(decision)) {
        return NextResponse.json({ error: t(req, 'api.volunteerRequestInvalidDecision') }, { status: 400 });
    }

    const existing = await prisma.volunteerRequest.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (existing.status !== "PENDING_BOARD") {
        return NextResponse.json({ error: t(req, 'api.volunteerRequestNotPendingBoard') }, { status: 400 });
    }

    const newStatus = decision === "approve" ? "APPROVED" : "REJECTED";

    const request = await prisma.$transaction(async (tx) => {
        const updated = await tx.volunteerRequest.update({
            where: { id },
            data: {
                status: newStatus,
                boardReviewedById: ctx.id,
                boardReviewedAt: new Date(),
                boardNotes,
            },
            include: {
                unit: { select: { id: true, code: true, nameAr: true } },
                requestedBy: { select: { id: true, name: true, email: true } },
            },
        });

        if (decision === "approve") {
            // إنشاء/تفعيل سجل المتطوع وربطه بالمكتب (UnitAssignment)
            let volunteer = await tx.volunteer.findUnique({ where: { email: existing.email } });
            if (!volunteer) {
                volunteer = await tx.volunteer.create({
                    data: {
                        name: existing.fullName,
                        email: existing.email,
                        phone: existing.phone || null,
                        skills: existing.proposedRole,
                        availability: null,
                        message: existing.notes || null,
                        status: "approved",
                    },
                });
            } else {
                await tx.volunteer.update({
                    where: { id: volunteer.id },
                    data: { status: "approved", name: existing.fullName, phone: existing.phone || null },
                });
            }

            // ربط المتطوع بالمكتب عبر UnitAssignment (إن لم يكن مرتبطاً مسبقاً)
            const existingAssignment = await tx.unitAssignment.findFirst({
                where: {
                    unitId: existing.unitId,
                    targetType: "volunteer",
                    targetId: volunteer.id,
                },
            });
            if (!existingAssignment) {
                await tx.unitAssignment.create({
                    data: {
                        unitId: existing.unitId,
                        targetType: "volunteer",
                        targetId: volunteer.id,
                        volunteerId: volunteer.id,
                        position: "member",
                        title: existing.proposedRole,
                        permissions: "{}",
                        status: "active",
                        assignedById: ctx.id,
                    },
                });
            }

            // تحديث createdUserId إذا كان هناك مستخدم مرتبط بالبريد
            const linkedUser = await tx.user.findUnique({ where: { email: existing.email } });
            if (linkedUser) {
                await tx.volunteerRequest.update({
                    where: { id },
                    data: { createdUserId: linkedUser.id },
                });
            }
        }

        return updated;
    });

    await recordAuditLog({
        userId: ctx.id,
        action: `volunteer_request.board_review_${decision}`,
        targetTable: "VolunteerRequest",
        targetId: request.id,
        details: { status: newStatus, boardNotes, unitId: existing.unitId, volunteerEmail: existing.email },
        req,
    });

    return NextResponse.json({ request });
}
