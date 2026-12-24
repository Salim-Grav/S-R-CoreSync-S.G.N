import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/db";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { sendOtpEmail } from "@/lib/email";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { attemptsKeyFor, clearFailedAttempts } from "@/lib/otp-attempts";
import { normalizeOtpIdentifier } from "@/lib/otp-verification";
import { logger } from "@/lib/logger";

// حماية من الإساءة: إرسال OTP مكلف (واتساب) — ٥ رسائل كل ١٠ دقائق لكل IP
const otpLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 10 * 60_000, name: "otp-send", failClosed: false });

// حدّ لكل وجهة (بريد/جوال): ٣ رسائل كل ١٠ دقائق لنفس المستلم
const otpDestLimiter = createSharedRateLimiter({ maxRequests: 3, windowMs: 10 * 60_000, name: "otp-send-dest", failClosed: false });

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const limited = await tooManyShared(otpLimiter, clientKey(req));
  if (limited) return limited;

  try {
    const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
    const body = await req.json().catch(() => ({}));
    // توحيد المعرّف (هاتف بلا مسافات/شرطات أو بريد بأحرف صغيرة) حتى يتطابق
    // مع ما يُدخله المستخدم في نموذج الانتساب لاحقًا.
    const identifier = normalizeOtpIdentifier(body?.identifier);
    if (!identifier) {
      return NextResponse.json({ error: tReq(req, 'api.otpIdentifierRequired') }, { status: 400 });
    }

    // حدّ لكل وجهة حتى لا يُغرق أحد مستلماً برسائل حتى لو تغيّر الـIP
    const destLimited = await tooManyShared(otpDestLimiter, identifier);
    if (destLimited) return destLimited;

    // Generate 6-digit code (cryptographically secure)
    const code = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    // Invalidate old codes for this identifier
    await prisma.otpCode.updateMany({
      where: { identifier, used: false },
      data: { used: true },
    });

    // رمز جديد يُصفّر عدّاد المحاولات الخاطئة لهذه الوجهة
    await clearFailedAttempts(attemptsKeyFor(identifier));

    await prisma.otpCode.create({
      data: { identifier, code, expiresAt },
    });

    // Send via WhatsApp if it looks like a phone number
    const isPhone = /^\+?\d{7,15}$/.test(identifier.replace(/\s/g, ""));
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

    if (isPhone) {
      const msg = getApiMessage(locale, 'otp.whatsappMessage', { code, expiresIn: "5" });
      try {
        await sendWhatsAppMessage(identifier, msg);
      } catch (e: unknown) {
        logger.error("API/otp/send whatsapp", e);
        const errMsg = e instanceof Error ? e.message : "";
        if (/instance|stopped|invalid|api key|token|not configured/i.test(errMsg)) {
          return NextResponse.json(
            { error: getApiMessage(locale, 'otp.whatsappUnavailable') },
            { status: 503 }
          );
        }
        return NextResponse.json({ error: getApiMessage(locale, 'api.otpSendFailed') }, { status: 502 });
      }
    } else if (isEmail) {
      try {
        const sent = await sendOtpEmail(identifier, code, locale);
        if (!sent) {
          return NextResponse.json({ error: getApiMessage(locale, 'otp.emailUnavailable') }, { status: 503 });
        }
      } catch (e: unknown) {
        logger.error("API/otp/send email", e);
        return NextResponse.json({ error: getApiMessage(locale, 'api.otpSendFailed') }, { status: 502 });
      }
    } else {
      return NextResponse.json({ error: tReq(req, 'api.otpIdentifierInvalid') }, { status: 400 });
    }

    return NextResponse.json({ message: tReq(req, 'api.otpSent'), expiresIn: 300 });
  } catch (e: unknown) {
    logger.error("API/otp/send", e);
    return NextResponse.json({ error: tReq(req, 'api.internalError') }, { status: 500 });
  }
}