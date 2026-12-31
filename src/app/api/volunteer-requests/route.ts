import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";
import { isAdmin } from "@/lib/auth-helpers";
import { getUserUnitAccess, canManageUnit, isOrganizationManager } from "@/lib/org-structure";

function t(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
    return getApiMessage(locale, key, vars);
}

/**
 * GET /api/volunteer-requests
 * نطاق العرض: OFFICE_HEAD يرى طلبات مكتبه فقط؛ TECH_OFFICE/BOARD/SUPER_ADMIN يرون جميع الطلبات.
 */
export async function GET(req: NextRequest) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const access = await getUserUnitAccess(ctx.id);
    const isTop = isAdmin(ctx.role, ctx.roleLevel);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const unitId = searchParams.get("unitId");
    const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
    const offset = Number(searchParams.get("offset")) || 0;

    const where: any = {};
    if (status && ["PENDING_TECH", "PENDING_BOARD", "APPROVED", "REJECTED"].includes(status)) {
        where.status = status;
    }

    // نطاق العرض حسب الصلاحية
    if (!isTop && !isOrganizationManager(ctx)) {
        // رئيس المكتب يرى طلبات مكتبه فقط
        const headUnitIds = access.headUnitIds;
        if (headUnitIds.length === 0) {
            return NextResponse.json({ requests: [], total: 0, limit, offset });
        }
        where.unitId = { in: headUnitIds };
    } else if (unitId) {
        where.unitId = unitId;
    }

    try {
        const [requests, total] = await Promise.all([
            prisma.volunteerRequest.findMany({
                where,
                orderBy: { createdAt: "desc" },
                take: limit,
                skip: offset,
                include: {
                    unit: { select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true } },
                    requestedBy: { select: { id: true, name: true, email: true } },
                    techReviewer: { select: { id: true, name: true, email: true } },
                    boardReviewer: { select: { id: true, name: true, email: true } },
                    createdUser: { select: { id: true, name: true, email: true } },
                },
            }),
            prisma.volunteerRequest.count({ where }),
        ]);

        return NextResponse.json({ requests, total, limit, offset });
    } catch {
        return NextResponse.json({ error: t(req, 'api.genericError') }, { status: 500 });
    }
}

/**
 * POST /api/volunteer-requests
 * رئيس المكتب يُنشئ طلب تطوع جديد بحالة PENDING_TECH.
 */
export async function POST(req: NextRequest) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const access = await getUserUnitAccess(ctx.id);
    if (isOrganizationManager(ctx) === false && access.headUnitIds.length === 0) {
        return NextResponse.json({ error: "Forbidden: no office head assignment" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const unitId = typeof body?.unitId === "string" ? body.unitId.trim() : "";
    const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const phone = typeof body?.phone === "string" ? body.phone.trim() : undefined;
    const proposedRole = typeof body?.proposedRole === "string" ? body.proposedRole.trim() : "";
    const notes = typeof body?.notes === "string" ? body.notes.trim() : undefined;

    if (!unitId || !fullName || !email || !proposedRole) {
        return NextResponse.json({ error: t(req, 'api.volunteerRequestMissingFields') }, { status: 400 });
    }

    // التحقق من أن الوحدة تابعة لرئيس المكتب (إن لم يكن مدير عام/قيادة)
    let unit: any = null;
    if (!isOrganizationManager(ctx)) {
        unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
        if (!unit) return NextResponse.json({ error: "Unit not found" }, { status: 404 });
        if (!access.headUnitIds.includes(unitId)) {
            return NextResponse.json({ error: "Forbidden: not head of this unit" }, { status: 403 });
        }
    } else {
        unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
        if (!unit) return NextResponse.json({ error: "Unit not found" }, { status: 404 });
    }

    try {
        const request = await prisma.volunteerRequest.create({
            data: {
                unitId,
                requestedById: ctx.id,
                fullName,
                email,
                phone,
                proposedRole,
                notes,
                status: "PENDING_TECH",
            },
            include: {
                unit: { select: { id: true, code: true, nameAr: true } },
                requestedBy: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "volunteer_request.create",
            targetTable: "VolunteerRequest",
            targetId: request.id,
            details: { unitId, fullName, email, proposedRole, status: "PENDING_TECH" },
            req,
        });

        // Loop 2: إشعار المكتب التقني عند طلب تطوع جديد (PENDING_TECH)
        const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
        const tLocal = (key: string, vars?: Record<string, string>) => getApiMessage(locale, key, vars);
        const techUsers = await prisma.user.findMany({
            where: { roleLevel: { lte: 1 } },
            select: { id: true },
        });
        if (techUsers.length > 0) {
            await prisma.notification.createMany({
                data: techUsers.map((u) => ({
                    userId: u.id,
                    title: tLocal('notification.volunteerRequestNew'),
                    message: tLocal('notification.volunteerRequestNewMessage', { name: fullName, role: proposedRole }),
                    link: `/dashboard/v2/volunteer-requests/${request.id}`,
                })),
            }).catch(() => { });
        }

        return NextResponse.json({ request }, { status: 201 });
    } catch {
        return NextResponse.json({ error: t(req, 'api.genericError') }, { status: 500 });
    }
}
