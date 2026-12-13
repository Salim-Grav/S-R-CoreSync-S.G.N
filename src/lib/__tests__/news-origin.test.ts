import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({
  prisma: {
    post: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db";
import { GET as newsGET } from "@/app/api/news/route";
import {
  appendPartnerReadMoreLink,
  isRelevantNews,
  normalizePostNewsCategory,
  normalizeSourceLabel,
  resolveSyncedPostOrigin,
} from "../news-origin";

describe("Post newsCategory, sourceLabel & pinning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("classifies community vs partner synced sources cleanly", () => {
    expect(resolveSyncedPostOrigin("facebook-sgn")).toEqual({
      newsCategory: "community",
      sourceLabel: null,
    });
    expect(resolveSyncedPostOrigin("sy-nl.org")).toEqual({
      newsCategory: "community",
      sourceLabel: null,
    });
    expect(resolveSyncedPostOrigin("youtube")).toEqual({
      newsCategory: "community",
      sourceLabel: null,
    });
    expect(resolveSyncedPostOrigin("nos-netherlands")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "NOS Nieuws",
    });
    expect(resolveSyncedPostOrigin("euronews-europe")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "Euronews",
    });
    expect(resolveSyncedPostOrigin("tweakers-tech")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "Tweakers",
    });
    expect(resolveSyncedPostOrigin("nu-sport")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "NU.nl",
    });
    expect(resolveSyncedPostOrigin("techcrunch-tech")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "TechCrunch",
    });
    expect(resolveSyncedPostOrigin("arstechnica-tech")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "Ars Technica",
    });
    expect(resolveSyncedPostOrigin("wired-tech")).toEqual({
      newsCategory: "partner_general",
      sourceLabel: "WIRED",
    });
  });

  it("normalizes newsCategory and optional sourceLabel", () => {
    expect(normalizePostNewsCategory("partner_general")).toBe("partner_general");
    expect(normalizePostNewsCategory("anything_else")).toBe("community");
    expect(normalizeSourceLabel("   ")).toBeNull();
    expect(normalizeSourceLabel("  NOS Nieuws  ")).toBe("NOS Nieuws");
    expect(normalizeSourceLabel("x".repeat(140))?.length).toBe(100);
  });

  it("orders GET /api/news with isPinned desc first and filters by newsCategory", async () => {
    vi.mocked((prisma as any).post.findMany).mockResolvedValueOnce([]);
    vi.mocked((prisma as any).post.count).mockResolvedValueOnce(0);

    const res = await newsGET(
      new NextRequest("http://localhost/api/news?newsCategory=community&locale=ar")
    );
    expect(res.status).toBe(200);
    expect((prisma as any).post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ published: true, locale: "ar", newsCategory: "community" }),
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      })
    );
  });

  it("filters general RSS items by allowedKeywords and appends localized source link", () => {
    expect(isRelevantNews("Nieuwe regels IND voor verblijfsvergunning", "")).toBe(true);
    expect(isRelevantNews("ارتفاع أسعار العقارات في هولندا", "إعانة السكن")).toBe(true);
    expect(isRelevantNews("Local football club wins match", "Sports update")).toBe(false);
    expect(isRelevantNews("Anything", "desc", ["custom"])).toBe(false);
    expect(isRelevantNews("Custom keyword match", "desc", ["custom"])).toBe(true);

    const arBody = appendPartnerReadMoreLink("<p>ملخص</p>", "https://nos.nl/artikel/1", "ar");
    expect(arBody).toContain("اقرأ التفاصيل الكاملة");
    expect(arBody).toContain('href="https://nos.nl/artikel/1"');

    const nlBody = appendPartnerReadMoreLink("<p>Tekst</p>", "https://nos.nl/artikel/1", "nl");
    expect(nlBody).toContain("Lees het volledige bericht");
    expect(nlBody).not.toContain("اقرأ");

    // Idempotent if link already present
    expect(appendPartnerReadMoreLink(arBody, "https://nos.nl/artikel/1", "ar")).toBe(arBody);
  });
});
