import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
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

    const [notifications, ndaSignatures, recentMembers] = await Promise.all([
      prisma.notification.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true, message: true, link: true, createdAt: true },
      }),
      prisma.ndaSignature.findMany({
        orderBy: { signedAt: "desc" },
        take: 5,
        select: { id: true, fullName: true, email: true, signedAt: true },
      }),
      prisma.member.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, nameAr: true, status: true, createdAt: true },
      }),
    ]);

    return NextResponse.json({
      notifications,
      ndaSignatures,
      recentMembers,
    });
  } catch (err: unknown) {
    logger.error("API/dashboard/activity-feed", "Activity Feed API Error:", err);
    return NextResponse.json({ error: tReq(req, 'api.internalError') }, { status: 500 });
  }
}
