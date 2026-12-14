import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { buildCardVerifyUrl } from "@/lib/card-display";
import { SITE_URL } from "@/lib/site";
import { guardFeatureApi } from "@/lib/feature-flags";
import { isStaffSession } from "@/lib/staff-session";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

const qrLimiter = createSharedRateLimiter({
  maxRequests: 240,
  windowMs: 60_000,
  name: "membership-card-qr",
});

const ALLOWED_LOCALES = new Set(["ar", "en", "nl"]);

/**
 * GET /api/membership-cards/qr?code=<qrToken|cardNumber>&locale=ar
 * يولّد رمز QR محلياً (SVG) لرابط التحقق من البطاقة — بدون أي خدمة خارجية.
 */
export async function GET(req: Request) {
  // الطاقم (admin/editor) يحتاج رمز QR لمعاينة البطاقات وطباعتها من لوحة التحكم
  // حتى عندما تكون خدمة البطاقات متوقفة مؤقتاً في الواجهة العامة.
  if (!(await isStaffSession())) {
    const flagBlock = await guardFeatureApi("membership_card");
    if (flagBlock) return flagBlock;
  }

  const limited = await tooManyShared(qrLimiter, clientKey(req));
  if (limited) return limited;

  const url = new URL(req.url);
  const code = (url.searchParams.get("code") || "").trim();
  const requestedLocale = (url.searchParams.get("locale") || "ar").toLowerCase();
  const locale = ALLOWED_LOCALES.has(requestedLocale) ? requestedLocale : "ar";

  if (!code || code.length > 160) {
    return NextResponse.json({ error: "Invalid code" }, { status: 400 });
  }

  try {
    const verifyUrl = buildCardVerifyUrl(SITE_URL, locale, code);
    const svg = await QRCode.toString(verifyUrl, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1a5632ff", light: "#ffffffff" },
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    logger.error("API/membership-cards/qr", "QR generation failed:", err);
    return NextResponse.json({ error: "Failed to generate QR" }, { status: 500 });
  }
}
