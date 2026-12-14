import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardFeatureApi } from "@/lib/feature-flags";
import {
  extractVerificationCode,
  toPublicCardVerification,
} from "@/lib/membership-cards";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

const verifyCardLimiter = createSharedRateLimiter({
  maxRequests: 60,
  windowMs: 60_000,
  name: "public-card-verify",
});

async function handleLookup(rawCode: string, req: NextRequest) {
  const flagBlock = await guardFeatureApi("verify_card");
  if (flagBlock) return flagBlock;

  const limited = await tooManyShared(verifyCardLimiter, clientKey(req));
  if (limited) return limited;

  const code = extractVerificationCode(rawCode);
  if (!code) {
    return NextResponse.json(
      { found: false, valid: false, status: "not_found", error: "يرجى إدخال رقم البطاقة أو مسح رمز QR" }, // i18n-ignore
      { status: 400 }
    );
  }

  try {
    const upperCode = code.toUpperCase();
    const numericOnly = /^\d+$/.test(code) ? parseInt(code, 10) : null;

    const card = await prisma.membershipCard.findFirst({
      where: {
        OR: [
          { cardNumber: upperCode },
          { qrToken: code },
          { qrToken: upperCode },
          ...(numericOnly !== null ? [{ member: { memberNumber: numericOnly } }] : []),
        ],
      },
      include: {
        member: {
          select: {
            nameAr: true,
            nameNl: true,
            status: true,
          },
        },
      },
    });

    if (!card) {
      return NextResponse.json(
        {
          found: false,
          valid: false,
          status: "not_found",
          error: "البطاقة غير موجودة أو لم يتم إصدارها", // i18n-ignore
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = toPublicCardVerification(card);

    return NextResponse.json(
      { found: true, ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error("API/membership-cards/verify", "Lookup failed:", err);
    return NextResponse.json({ error: "Failed to verify card" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code") || searchParams.get("token") || searchParams.get("id") || "";
  return handleLookup(code, req);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = typeof body?.code === "string" ? body.code : "";
  return handleLookup(code, req);
}
