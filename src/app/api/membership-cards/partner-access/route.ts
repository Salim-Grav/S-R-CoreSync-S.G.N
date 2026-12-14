import { NextRequest, NextResponse } from "next/server";
import { guardFeatureApi } from "@/lib/feature-flags";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import {
  PARTNER_COOKIE_NAME,
  PARTNER_SESSION_TTL_SECONDS,
  createPartnerVerifyToken,
  getConfiguredPartnerCodes,
  isPartnerVerifyCodeValid,
} from "@/lib/partner-verify-auth";

// 10 محاولات كل 10 دقائق لكل IP — fail-closed لمنع تخمين رموز الشركاء
const accessLimiter = createSharedRateLimiter({
  maxRequests: 10,
  windowMs: 10 * 60_000,
  name: "partner-verify-access",
  failClosed: true,
});

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/**
 * POST /api/membership-cards/partner-access  { code }
 * يتحقق من رمز وصول الشريك (PARTNER_VERIFY_CODES) ويمنح كوكي جلسة موقعة قصيرة (12 ساعة).
 */
export async function POST(req: NextRequest) {
  const flagBlock = await guardFeatureApi("verify_card");
  if (flagBlock) return flagBlock;

  const limited = await tooManyShared(accessLimiter, clientKey(req));
  if (limited) return limited;

  if (getConfiguredPartnerCodes().length === 0) {
    return NextResponse.json(
      { error: "PARTNER_ACCESS_NOT_CONFIGURED", code: "PARTNER_ACCESS_NOT_CONFIGURED" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const code = typeof body?.code === "string" ? body.code : "";
  if (!isPartnerVerifyCodeValid(code)) {
    return NextResponse.json(
      { error: "INVALID_PARTNER_CODE", code: "INVALID_PARTNER_CODE" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const token = createPartnerVerifyToken();
  if (!token) {
    return NextResponse.json(
      { error: "PARTNER_ACCESS_NOT_CONFIGURED", code: "PARTNER_ACCESS_NOT_CONFIGURED" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const res = NextResponse.json(
    { ok: true, expiresInSeconds: PARTNER_SESSION_TTL_SECONDS },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(PARTNER_COOKIE_NAME, token, {
    ...COOKIE_OPTIONS,
    maxAge: PARTNER_SESSION_TTL_SECONDS,
  });
  return res;
}

/** DELETE /api/membership-cards/partner-access — إنهاء جلسة الشريك على هذا الجهاز. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(PARTNER_COOKIE_NAME, "", { ...COOKIE_OPTIONS, maxAge: 0 });
  return res;
}
