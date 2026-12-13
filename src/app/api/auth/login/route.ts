import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { signMobileToken } from "@/lib/mobile-token";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// 🔐 حماية من تخمين كلمة السر: ٨ محاولات كل ١٠ دقائق لكل IP + بريد
const loginLimiter = createSharedRateLimiter({ maxRequests: 8, windowMs: 10 * 60_000, name: "mobile-login", failClosed: true });

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!rawEmail || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const limited = await tooManyShared(loginLimiter, clientKey(req, rawEmail));
    if (limited) return limited;

    const user = await prisma.user.findUnique({
      where: { email: rawEmail },
      include: { permissions: true },
    });
    if (!user || !user.password) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }
    if (user.status === "suspended" || user.status === "pending") {
      return NextResponse.json({ error: "Account is not active" }, { status: 403 });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        roleLevel: (user as any).roleLevel ?? 3,
        departmentId: (user as any).departmentId ?? null,
        subRoleTitle: (user as any).subRoleTitle ?? null,
        isSystemOwner: Boolean((user as any).isSystemOwner),
        status: (user as any).status ?? "active",
        membershipType: (user as any).membershipType ?? "free_trial",
        freeUsesCount: (user as any).freeUsesCount ?? 0,
        membershipExpiresAt: (user as any).membershipExpiresAt ?? null,
        permissions: (user as any).permissions ?? null,
      },
      // توكن موقّع بـ HMAC مع انتهاء صلاحية — لا نُعيد معرّف المستخدم الخام أبداً
      token: signMobileToken(user.id),
    });
  } catch (e: unknown) {
    logger.error("API/auth/login", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
