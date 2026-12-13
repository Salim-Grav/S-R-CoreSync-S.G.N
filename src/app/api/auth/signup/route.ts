import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";

// 🔐 حماية من إنشاء حسابات وهمية بالجملة
const signupLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 60 * 60_000, name: "auth-signup", failClosed: true });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const limited = await tooManyShared(signupLimiter, clientKey(req));
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawName || !rawEmail || !password) {
      return NextResponse.json({ error: t(req, 'api.allFieldsRequired') }, { status: 400 });
    }
    if (rawName.length > 120 || rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
      return NextResponse.json({ error: t(req, 'api.emailInvalid') }, { status: 400 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: t(req, 'api.passwordMinLength') }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email: rawEmail } });
    if (existing) return NextResponse.json({ error: t(req, 'api.emailInUse') }, { status: 400 });
    const hashed = await bcrypt.hash(password, 12);
    await prisma.user.create({ data: { name: rawName, email: rawEmail, password: hashed } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: t(req, 'api.internalError') }, { status: 500 });
  }
}
