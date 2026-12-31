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
 * POST /api/volunteer-requests/[id]/tech-review
 * المكتب التقني / SUPER_ADMIN ينقل الطلب من PENDING_TECH إلى PENDING_BOARD أو REJECTED مع ملاحظات تقنية.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
    // المكتب التقني أو القيادة أو SUPER_ADMIN فقط
    const isTechOffice = Boolean(ctx.flags?.canManageDepartmentMembers) || isTop;
    if (!isTechOffice) {
        return NextResponse.json({ error: "Forbidden: tech office only" }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const decision = body?.decision; // "approve" | "reject"
    const techNotes = typeof body?.techNotes === "string" ? body.techNotes.trim() : undefined;

    if (!decision || !["approve", "reject"].includes(decision)) {
        return NextResponse.json({ error: t(req, 'api.volunteerRequestInvalidDecision') }, { status: 400 });
    }

    const existing = await prisma.volunteerRequest.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (existing.status !== "PENDING_TECH") {
        return NextResponse.json({ error: t(req, 'api.volunteerRequestNotPendingTech') }, { status: 400 });
    }

    const newStatus = decision === "approve" ? "PENDING_BOARD" : "REJECTED";

    try {
        const request = await prisma.volunteerRequest.update({
            where: { id },
            data: {
                status: newStatus,
                techReviewedById: ctx.id,
                techReviewedAt: new Date(),
                techNotes,
            },
            include: {
                unit: { select: { id: true, code: true, nameAr: true } },
                requestedBy: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: `volunteer_request.tech_review_${decision}`,
            targetTable: "VolunteerRequest",
            targetId: request.id,
            details: { status: newStatus, techNotes, unitId: existing.unitId },
            req,
        });

        return NextResponse.json({ request });
    } catch {
        return NextResponse.json({ error: t(req, 'api.genericError') }, { status: 500 });
    }
}
