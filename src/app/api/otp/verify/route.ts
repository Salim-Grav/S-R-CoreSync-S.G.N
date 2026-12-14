import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import {
  MAX_FAILED_ATTEMPTS,
  attemptsKeyFor,
  clearFailedAttempts,
  readFailedAttempts,
  writeFailedAttempts,
} from "@/lib/otp-attempts";
import { logger } from "@/lib/logger";
import {
  OTP_VERIFICATION_TTL_MS,
  issueOtpVerificationToken,
  normalizeOtpIdentifier,
} from "@/lib/otp-verification";

// حماية من تخمين رمز OTP: ١٠ محاولات كل ١٠ دقائق لكل IP + معرّف
const verifyLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 10 * 60_000, name: "otp-verify", failClosed: true });

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const identifier = normalizeOtpIdentifier(body?.identifier);
    const code = typeof body?.code === "string" ? body.code.trim() : "";

    const limited = await tooManyShared(verifyLimiter, clientKey(req, identifier));
    if (limited) return limited;

    if (!identifier || !code) {
      return NextResponse.json({ error: tReq(req, 'api.otpCodeRequired') }, { status: 400 });
    }

    const otp = await prisma.otpCode.findFirst({
      where: {
        identifier,
        code,
        used: false,
        expiresAt: { gte: new Date() },
      },
    });

    if (!otp) {
      // حماية من البروبوكو: بعد ٣ محاولات خاطئة نبطل الرمز دائماً.
      const idKey = attemptsKeyFor(identifier);
      const n = (await readFailedAttempts(idKey)) + 1;
      await writeFailedAttempts(idKey, n);
      if (n >= MAX_FAILED_ATTEMPTS) {
        await prisma.otpCode.updateMany({
          where: { identifier, used: false },
          data: { used: true },
        });
      }
      return NextResponse.json({ error: tReq(req, 'api.otpInvalid') }, { status: 400 });
    }

    // يُعلَّم الرمز مستخدمًا ويُصدر توكن إثبات ملكية (يُخزَّن هاشه فقط) في كتابة واحدة.
    await clearFailedAttempts(attemptsKeyFor(identifier));
    const { token, expiresAt } = await issueOtpVerificationToken(otp.id);

    // التوكن إلزامي لمسار تقديم الطلب: /api/member يرفض أي طلب بلا توكن صالح
    // مطابق للهاتف أو البريد، فلا يكفي التحقق في واجهة المتصفح.
    return NextResponse.json({
      message: tReq(req, 'api.otpVerified'),
      verified: true,
      verificationToken: token,
      verificationExpiresAt: expiresAt.toISOString(),
      verificationExpiresIn: Math.floor(OTP_VERIFICATION_TTL_MS / 1000),
    });
  } catch (e: unknown) {
    logger.error("API/otp/verify", e);
    return NextResponse.json({ error: tReq(req, 'api.internalError') }, { status: 500 });
  }
}