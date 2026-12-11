import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";

// حماية من تخمين رمز OTP: ١٠ محاولات كل ١٠ دقائق لكل IP + معرّف
const verifyLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 10 * 60_000, name: "otp-verify", failClosed: true });

// عدد المحاولات الخاطئة لكل معرّف (الذاكرة فقط؛ الحل الدائم يستخدم عمود `attempts` على جدول OtpCode)
const otpFailedAttempts = new Map<string, number>();

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  try {
    const { identifier, code } = await req.json();

    const limited = await tooManyShared(verifyLimiter, clientKey(req, String(identifier || "")));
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
      // ملاحظة: العدّد في الذاكرة؛ الحل الدائم يستخدم عمود `attempts` على جدول OtpCode.
      const n = (otpFailedAttempts.get(identifier) ?? 0) + 1;
      otpFailedAttempts.set(identifier, n);
      if (n >= 3) {
        await prisma.otpCode.updateMany({
          where: { identifier, used: false },
          data: { used: true },
        });
      }
      return NextResponse.json({ error: tReq(req, 'api.otpInvalid') }, { status: 400 });
    }

    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { used: true },
    });

    return NextResponse.json({ message: tReq(req, 'api.otpVerified'), verified: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}