import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// 🔐 حماية من إنشاء حسابات وهمية بالجملة
const registerLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 60 * 60_000, name: "auth-register", failClosed: true });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  const limited = await tooManyShared(registerLimiter, clientKey(req));
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawName || !rawEmail || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }
    if (rawName.length > 120 || rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
      return NextResponse.json({ error: "Invalid name or email" }, { status: 400 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email: rawEmail } });
    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { name: rawName, email: rawEmail, password: hashedPassword, role: "member" },
    });

    return NextResponse.json({ id: user.id, name: user.name, email: user.email }, { status: 201 });
  } catch (e: unknown) {
    logger.error("API/auth/register", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
