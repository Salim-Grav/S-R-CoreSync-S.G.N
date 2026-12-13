import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/mobile-auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/server-permissions", () => ({ getUserAuthContext: vi.fn() }));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    appSetting: { findUnique: vi.fn(), upsert: vi.fn() },
    post: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import {
  getBreakingTickerPayload,
  parseSyriaTvRssXml,
  resetTickerCacheForTests,
} from "../breaking-ticker";
import { PUT as tickerPUT } from "@/app/api/breaking-ticker/route";

describe("Breaking News Ticker & Syria TV RSS", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetTickerCacheForTests();
    vi.restoreAllMocks();
  });

  it("parses up to 5 Arabic RSS items safely and ignores unsafe URLs", () => {
    const xml = `
      <rss><channel>
        <item><title><![CDATA[الخبر الأول من سوريا]]></title><link>https://www.syria.tv/1</link></item>
        <item><title>الخبر الثاني</title><link>javascript:alert(1)</link></item>
        <item><title>English headline should not pass Arabic guard</title><link>https://www.syria.tv/en</link></item>
        <item><title>الخبر الثالث</title><link>https://www.syria.tv/3</link></item>
        <item><title>الخبر الرابع</title><link>https://www.syria.tv/4</link></item>
        <item><title>الخبر الخامس</title><link>https://www.syria.tv/5</link></item>
        <item><title>الخبر السادس</title><link>https://www.syria.tv/6</link></item>
      </channel></rss>
    `;
    const items = parseSyriaTvRssXml(xml, 5);
    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({
      title: "الخبر الأول من سوريا",
      url: "https://www.syria.tv/1",
      external: true,
    });
    expect(items[1].url).toBeNull();
    expect(items[1].external).toBe(false);
  });

  it("returns disabled payload when AppSetting breaking_ticker enabled=false", async () => {
    vi.mocked((prisma as any).appSetting.findUnique).mockResolvedValueOnce({
      value: JSON.stringify({ enabled: false }),
    });
    const res = await getBreakingTickerPayload("ar");
    expect(res).toEqual({ enabled: false, source: "disabled", items: [] });
  });

  it("strictly isolates nl/en tickers from Arabic Syria TV RSS and uses localized fallback", async () => {
    vi.mocked((prisma as any).appSetting.findUnique).mockResolvedValueOnce({
      value: JSON.stringify({ enabled: true }),
    });
    vi.mocked((prisma as any).post.findMany).mockResolvedValueOnce([]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const nlRes = await getBreakingTickerPayload("nl");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(nlRes.enabled).toBe(true);
    expect(nlRes.source).toBe("fallback");
    expect(nlRes.items[0].title).toContain("Welkom");
  });

  it("requires admin/approver auth on PUT /api/breaking-ticker", async () => {
    vi.mocked(getSessionUser).mockResolvedValueOnce(null as any);
    const unauth = await tickerPUT(
      new NextRequest("http://localhost/api/breaking-ticker", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      })
    );
    expect(unauth.status).toBe(401);

    vi.mocked(getSessionUser).mockResolvedValueOnce({ id: "admin-1", role: "admin" } as any);
    vi.mocked(getUserAuthContext).mockResolvedValueOnce({
      id: "admin-1",
      roleLevel: 1,
      isSystemOwner: true,
      flags: { canApprovePublish: true },
    } as any);
    vi.mocked((prisma as any).appSetting.upsert).mockResolvedValueOnce({});

    const okRes = await tickerPUT(
      new NextRequest("http://localhost/api/breaking-ticker", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      })
    );
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data).toEqual({ ok: true, enabled: false });
  });
});
