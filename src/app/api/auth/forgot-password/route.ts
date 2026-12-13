import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import crypto from "crypto";
import { sendPasswordResetEmail } from "@/lib/email";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// حماية من الإساءة: منع إغراق بريد المستخدمين برسائل إعادة التعيين
const forgotLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 15 * 60_000, name: "forgot-password", failClosed: true });

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const limited = await tooManyShared(forgotLimiter, clientKey(req));
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!rawEmail) return NextResponse.json({ error: t(req, 'api.emailRequired') }, { status: 400 });

    const user = await prisma.user.findUnique({ where: { email: rawEmail } });

    // 🔒 لا نكشف وجود البريد من عدمه (User enumeration): نفس الرد دائماً.
    // إن لم يكن هناك حساب نُعيد رسالة النجاح نفسها دون إرسال أي بريد.
    if (!user || !user.email) {
      return NextResponse.json({ message: t(req, 'api.emailSent') });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 3600000); // 1 hour

    // إبطال أي رموز سابقة غير مستخدمة لهذا البريد قبل إصدار رمز جديد.
    await prisma.passwordResetToken.deleteMany({ where: { email: user.email, used: false } }).catch(() => {});

    await prisma.passwordResetToken.create({ data: { email: user.email, token, expires } });

    const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
    try {
      await sendPasswordResetEmail(user.email, token, locale);
    } catch (err) {
      // Log SMTP failure without turning this endpoint into a user-enumeration oracle.
      logger.error("API/auth/forgot-password", "SMTP send failed:", err);
    }

    return NextResponse.json({ message: t(req, 'api.emailSent') });
  } catch {
    return NextResponse.json({ error: t(req, 'api.genericError') }, { status: 500 });
  }
}
