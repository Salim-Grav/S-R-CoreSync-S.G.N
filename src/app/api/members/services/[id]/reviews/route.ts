import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { normalizeRating, normalizeComment, isCommentTooLong } from "@/lib/reviews";
import { guardFeatureApi } from "@/lib/feature-flags";

/**
 * تقييمات مزوّدي الخدمات.
 *
 * 🔐 ما كان خطأً قبل هذه الدفعة:
 * - `rating` يُقبل كما هو (٩٩٩٩ أو سالب أو NaN) فيفسد المعدّل العام.
 * - لا حدّ لعدد التقييمات: مستخدم واحد يضخّ مئات التقييمات لنفس الخدمة.
 * - لا تحقّق أن `id` مزوّد خدمة فعلاً (تقييمات معلّقة على معرّفات وهمية).
 * - `error: e.message` يكشف تفاصيل قاعدة البيانات للعميل.
 */

const reviewLimiter = createSharedRateLimiter({ maxRequests: 6, windowMs: 10 * 60_000, name: "service-review" });

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // تقييمات مزوّدي الخدمات جزء من خدمة خريطة المراكز ودليل الأعضاء (map)
  const flagBlock = await guardFeatureApi("map");
  if (flagBlock) return flagBlock;

  const { id } = await params;
  try {
    const reviews = await prisma.serviceReview.findMany({
      where: { serviceId: id },
      include: {
        reviewer: {
          select: {
            name: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ reviews });
  } catch (error) {
    logger.error("API/members/services/[id]/reviews", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const flagBlock = await guardFeatureApi("map");
  if (flagBlock) return flagBlock;

  const { id } = await params;
  const sessionUser = await getSessionUser(req);
  if (!sessionUser?.id) {
    return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
  }

  const limited = await tooManyShared(reviewLimiter, sessionUser.id);
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));

    const rating = normalizeRating(body?.rating);
    if (rating === null) {
      return NextResponse.json({ error: t(req, "api.invalidRating") }, { status: 400 });
    }

    const comment = normalizeComment(body?.comment) ?? "";
    if (isCommentTooLong(body?.comment)) {
      return NextResponse.json({ error: t(req, "api.fieldTooLong") }, { status: 400 });
    }

    const member = await prisma.member.findUnique({
      where: { id },
      select: { userId: true, isServiceProvider: true },
    });

    // لا تقييم على عضو غير موجود أو غير مسجّل كمزوّد خدمة.
    if (!member || !member.isServiceProvider) {
      return NextResponse.json({ error: t(req, "api.notFound") }, { status: 404 });
    }

    if (member.userId === sessionUser.id) {
      return NextResponse.json({ error: t(req, "api.reviewSelf") }, { status: 400 });
    }

    // تقييم واحد لكل مستخدم لكل خدمة: التحديث بدل التكرار.
    const existing = await prisma.serviceReview.findFirst({
      where: { serviceId: id, reviewerId: sessionUser.id },
      select: { id: true },
    });

    const review = existing
      ? await prisma.serviceReview.update({
          where: { id: existing.id },
          data: { rating, comment: comment || null },
        })
      : await prisma.serviceReview.create({
          data: {
            serviceId: id,
            reviewerId: sessionUser.id,
            rating,
            comment: comment || null,
          },
        });

    return NextResponse.json({ success: true, updated: Boolean(existing), review });
  } catch (error) {
    logger.error("API/members/services/[id]/reviews POST", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}
