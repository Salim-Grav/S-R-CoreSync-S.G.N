import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { endpointLimiters } from "@/lib/endpoint-limits";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { guardFeatureApi } from "@/lib/feature-flags";

/**
 * GET /api/members/directory — دليل الأعضاء العام (بيانات مختصرة).
 * S-03: حدّ ٦٠ طلبًا/دقيقة/IP (fail-closed) + ترقيم إجباري: page ≥ 1، limit بين 1 و50 (الافتراضي 20).
 */
export async function GET(req: NextRequest) {
  const flagBlock = await guardFeatureApi("map");
  if (flagBlock) return flagBlock;

  const limited = await tooManyShared(endpointLimiters.directoryRead, clientKey(req));
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const gender = searchParams.get("gender") || "";
  const originCity = searchParams.get("originCity") || "";
  const nlProvincie = searchParams.get("nlProvincie") || "";

  const parsedPage = parseInt(searchParams.get("page") || "1", 10);
  const parsedLimit = parseInt(searchParams.get("limit") || "20", 10);
  const page = Math.min(1000, Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1));
  const limit = Math.min(50, Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 20));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { status: "accepted", showInPublicProfile: true };

  if (q) {
    where.OR = [
      { nameAr: { contains: q } },
      { nameNl: { contains: q } },
      { nlCity: { contains: q } },
    ];
  }
  if (gender) where.gender = gender;
  if (originCity) where.originCity = originCity;
  if (nlProvincie) where.nlProvincie = nlProvincie;

  const [members, total] = await Promise.all([
    prisma.member.findMany({
      where: where as any,
      select: {
        id: true, nameAr: true, nameNl: true,
        originCity: true, nlProvincie: true, nlCity: true, createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.member.count({ where: where as any }),
  ]);

  return NextResponse.json({ members, total, page, limit, totalPages: Math.ceil(total / limit) });
}
