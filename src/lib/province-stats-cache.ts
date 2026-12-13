import { prisma } from "@/lib/db";
import { buildAllTwelveProvinceStats, normalizeDutchProvince } from "@/lib/nl-provinces";

export type ProvinceStats = {
  total: number;
  provinceData: { name: string; isoCode: string; count: number }[];
  byCode: Record<string, number>;
  byName: Record<string, number>;
};

let cache: { data: ProvinceStats; time: number } | null = null;
const TTL = 5 * 60 * 1000;

export function invalidateProvinceStatsCache(): void {
  cache = null;
}

export async function getCachedProvinceStats(): Promise<ProvinceStats> {
  if (cache && Date.now() - cache.time < TTL) {
    return cache.data;
  }

  // Only count approved/active community members + active unlinked users
  const [members, unlinkedActiveUsers] = await Promise.all([
    prisma.member.findMany({
      where: { status: { in: ["accepted", "active"] } },
      select: {
        nlProvincie: true,
        nlCity: true,
        user: { select: { provinceCode: true, status: true } },
      },
    }),
    prisma.user.findMany({
      where: { status: "active", members: null },
      select: { provinceCode: true, location: true },
    }),
  ]);

  const provMap: Record<string, number> = {};
  let total = 0;

  for (const m of members) {
    if (m.user?.status && m.user.status !== "active") {
      continue;
    }
    total++;
    const matched =
      normalizeDutchProvince(m.user?.provinceCode) ??
      normalizeDutchProvince(m.nlProvincie) ??
      normalizeDutchProvince(m.nlCity);
    if (matched) {
      provMap[matched.id] = (provMap[matched.id] || 0) + 1;
    }
  }

  for (const u of unlinkedActiveUsers) {
    const matched = normalizeDutchProvince(u.provinceCode) ?? normalizeDutchProvince(u.location);
    if (matched) {
      provMap[matched.id] = (provMap[matched.id] || 0) + 1;
      total++;
    }
  }

  const { provinceData, byName, byCode } = buildAllTwelveProvinceStats(provMap);
  const data: ProvinceStats = { total, provinceData, byCode, byName };
  cache = { data, time: Date.now() };
  return data;
}
