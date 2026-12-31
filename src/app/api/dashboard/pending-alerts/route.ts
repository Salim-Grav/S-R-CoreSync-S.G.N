import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { logger } from "@/lib/logger";

function tReq(req: Request, key: string) {
    const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
    return getApiMessage(locale, key);
}

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
            return NextResponse.json({ error: tReq(req, 'api.unauthorized') }, { status: 401 });
        }

        const [pendingMembers, pendingVolunteers] = await Promise.all([
            prisma.member.findMany({
                where: { status: "pending" },
                orderBy: { createdAt: "desc" },
                take: 5,
                select: { id: true, nameAr: true, createdAt: true },
            }),
            prisma.volunteerRequest.findMany({
                where: { status: "PENDING_TECH" },
                orderBy: { createdAt: "desc" },
                take: 5,
                select: { id: true, nameAr: true, createdAt: true },
            }),
        ]);

        const pendingMembersCount = await prisma.member.count({ where: { status: "pending" } });
        const pendingVolunteersCount = await prisma.volunteerRequest.count({ where: { status: "PENDING_TECH" } });

        return NextResponse.json({
            pendingMembersCount,
            pendingMembers,
            pendingVolunteersCount,
            pendingVolunteers,
        });
    } catch (error: any) {
        logger.error("API/dashboard/pending-alerts", "Pending Alerts API Error:", error);
        return NextResponse.json({ error: tReq(req, 'api.internalError') }, { status: 500 });
    }
}

