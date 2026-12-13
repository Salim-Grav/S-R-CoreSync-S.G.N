import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    member: { findMany: vi.fn() },
    user: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { GET as provinceStatsGET } from "@/app/api/public/province-stats/route";
import {
  DUTCH_PROVINCES,
  buildAllTwelveProvinceStats,
  normalizeDutchProvince,
} from "../nl-provinces";

describe("12-Province Netherlands Map & Live DB Stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes Dutch province names, ISO codes, Arabic names, and cities", () => {
    expect(normalizeDutchProvince("zuid-holland")?.isoCode).toBe("NL-ZH");
    expect(normalizeDutchProvince("NL-NH")?.id).toBe("Noord-Holland");
    expect(normalizeDutchProvince("شمال برابنت")?.id).toBe("Noord-Brabant");
    expect(normalizeDutchProvince("Eindhoven")?.id).toBe("Noord-Brabant");
    expect(normalizeDutchProvince("Unknown Place")).toBeNull();
  });

  it("emits all 12 provinces with both canonical names and NL-XX ISO codes", () => {
    const built = buildAllTwelveProvinceStats({
      "Zuid-Holland": 14,
      "Noord-Holland": 9,
    });
    expect(built.provinceData).toHaveLength(DUTCH_PROVINCES.length);
    expect(built.provinceData).toHaveLength(12);
    expect(built.byCode["NL-ZH"]).toBe(14);
    expect(built.byCode["NL-NH"]).toBe(9);
    expect(built.byCode["NL-LI"]).toBe(0);
    expect(built.byName["Zuid-Holland"]).toBe(14);
  });

  it("provides pastel map color and localized main cities for all 12 provinces", () => {
    expect(DUTCH_PROVINCES).toHaveLength(12);
    for (const p of DUTCH_PROVINCES) {
      expect(p.isoCode).toMatch(/^NL-[A-Z]{2}$/);
      expect(p.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(p.cities.ar.length).toBeGreaterThan(3);
      expect(p.cities.en.length).toBeGreaterThan(3);
      expect(p.cities.nl.length).toBeGreaterThan(3);
    }
  });

  it("aggregates Member + unlinked active User rows in GET /api/public/province-stats", async () => {
    vi.mocked((prisma as any).member.findMany).mockResolvedValueOnce([
      { nlProvincie: "Zuid-Holland", nlCity: "Den Haag" },
      { nlProvincie: "Noord-Holland", nlCity: "Amsterdam" },
    ]);
    vi.mocked((prisma as any).user.findMany).mockResolvedValueOnce([
      { location: "Utrecht" },
    ]);

    const res = await provinceStatsGET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.total).toBe(3);
    expect(data.byCode["NL-ZH"]).toBe(1);
    expect(data.byCode["NL-NH"]).toBe(1);
    expect(data.byCode["NL-UT"]).toBe(1);
    expect(data.provinceData).toHaveLength(12);
  });
});
