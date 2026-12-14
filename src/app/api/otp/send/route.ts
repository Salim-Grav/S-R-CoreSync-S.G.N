import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/db";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { attemptsKeyFor, clearFailedAttempts } from "@/lib/otp-attempts";
import { normalizeOtpIdentifier } from "@/lib/otp-verification";
import { logger } from "@/lib/logger";

// حماية من الإساءة: إرسال OTP مكلف (واتساب) — ٥ رسائل كل ١٠ دقائق لكل IP
const otpLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 10 * 60_000, name: "otp-send", failClosed: true });

// حدّ لكل وجهة (بريد/جوال): ٣ رسائل كل ١٠ دقائق لنفس المستلم
const otpDestLimiter = createSharedRateLimiter({ maxRequests: 3, windowMs: 10 * 60_000, name: "otp-send-dest", failClosed: true });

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
        const nodemailer = await import("nodemailer");
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.hostinger.com",
          port: Number(process.env.SMTP_PORT) || 465,
          secure: (Number(process.env.SMTP_PORT) || 465) === 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        const fromAddr = process.env.SMTP_FROM || process.env.SMTP_USER || "";
        if (!fromAddr || !process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
          return NextResponse.json({ error: getApiMessage(locale, 'otp.emailUnavailable') }, { status: 503 });
        }
        const senderName = process.env.SMTP_FROM_NAME || tReq(req, 'otp.senderName');
        await transporter.sendMail({
          from: `"${senderName}" <${fromAddr}>`,
          to: identifier,
          subject: tReq(req, 'otp.emailSubject'),
          html: `
            <div style="font-family: Arial; max-width: 480px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
              <h2 style="color: #1a5632;">${getApiMessage(locale, 'otp.emailHeading')}</h2>
              <p>${getApiMessage(locale, 'otp.emailBody')}</p>
              <div style="font-size: 32px; font-weight: bold; text-align: center; color: #1a5632; letter-spacing: 8px; padding: 16px; background: #f0fdf4; border-radius: 8px; margin: 16px 0;">${code}</div>
              <p style="color: #6b7280; font-size: 12px;">${getApiMessage(locale, 'otp.emailExpiry', { minutes: "5" })}</p>
            </div>
          `,
        });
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