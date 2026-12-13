import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { buildAllTwelveProvinceStats, normalizeDutchProvince } from "@/lib/nl-provinces";

// ─── Module-level cache (5 min) — يقلّل الاستعلامات على القاعدة ──────────────
type ProvinceStats = {
  total: number;
  provinceData: { name: string; isoCode: string; count: number }[];
  byCode: Record<string, number>;
  byName: Record<string, number>;
};

let cache: { data: ProvinceStats; time: number } | null = null;
const TTL = 5 * 60 * 1000;

async function buildStats(): Promise<ProvinceStats> {
  const [members, unlinkedActiveUsers] = await Promise.all([
    prisma.member.findMany({
      where: { status: { not: "rejected" } },
      select: { nlProvincie: true, nlCity: true },
    }),
    prisma.user.findMany({
      where: { status: "active", members: null, location: { not: null } },
      select: { location: true },
    }),
  ]);

  const provMap: Record<string, number> = {};
  let total = 0;

  for (const m of members) {
    total++;
    const matched = normalizeDutchProvince(m.nlProvincie) ?? normalizeDutchProvince(m.nlCity);
    if (matched) {
      provMap[matched.id] = (provMap[matched.id] || 0) + 1;
    }
  }

  for (const u of unlinkedActiveUsers) {
    const matched = normalizeDutchProvince(u.location);
    if (matched) {
      provMap[matched.id] = (provMap[matched.id] || 0) + 1;
      total++;
    }
  }

  const { provinceData, byName, byCode } = buildAllTwelveProvinceStats(provMap);
  return { total, provinceData, byCode, byName };
}

export async function GET() {
  try {
    if (cache && Date.now() - cache.time < TTL) {
      return NextResponse.json(cache.data, {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      });
    }

    const data = await buildStats();
    cache = { data, time: Date.now() };

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
    });
  } catch (err) {
    logger.error("API/public/province-stats", "error:", err);
    return NextResponse.json(
      { total: 0, provinceData: [] },
      { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } }
    );
  }
}
