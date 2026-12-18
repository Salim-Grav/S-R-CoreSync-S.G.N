import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// 🔐 منع تضخيم عدّاد المشاهدات وجدول memberView بطلبات آلية
const profileLimiter = createSharedRateLimiter({ maxRequests: 60, windowMs: 60_000, name: "member-profile" });

function t(_req: Request, key: string) {
  const locale = (_req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await tooManyShared(profileLimiter, clientKey(_req));
  if (limited) return limited;

  const { id } = await params;
  const member = await prisma.member.findUnique({
    where: { id, status: "accepted", showInPublicProfile: true },
    // بيانات عامة فقط — لا تُعاد سنة الميلاد ولا الجنس ولا محافظة المنشأ ولا الحالة الاجتماعية
    select: {
      id: true, memberNumber: true, nameAr: true, nameNl: true,
      nlProvincie: true, nlCity: true,
      avatar: true, originCity: true,
      educationLevel: true, profession: true, skills: true,
      expNl: true, expOutside: true, createdAt: true,
      isCvPublic: true, isServiceProvider: true, serviceDescription: true,
      membershipCard: {
        select: {
          cardNumber: true,
          issueDate: true,
          expiryDate: true,
          membershipType: true,
          cardStatus: true,
        },
      },
    },
  });
  if (!member) {
    return NextResponse.json({ error: t(_req, 'api.notFound') }, { status: 404 });
  }

  // Hide CV details if CV is not public
  if (!member.isCvPublic) {
    member.educationLevel = null;
    member.profession = null;
    member.skills = null;
    member.expNl = null;
    member.expOutside = null;
  }

  // Increment view count asynchronously
  try {
    await prisma.member.update({
      where: { id: member.id },
      data: { views: { increment: 1 } }
    });
    // Record detailed view
    await prisma.memberView.create({
      data: { memberId: member.id }
    });
  } catch (e) {
    logger.error("API/member", "View increment error:", e);
  }

  return NextResponse.json(member);
}
