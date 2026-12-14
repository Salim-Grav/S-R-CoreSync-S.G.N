import { describe, it, expect } from "vitest";
import {
  MEDIA_PROXY_DOMAINS,
  isMediaProxyAllowed,
  isMediaProxyAllowedUrl,
} from "../media-allowlist";

describe("media-allowlist — نطاقات بروكسي الصور /api/media", () => {
  it("يسمح بنطاقات المصادر المعروفة وكل نطاقاتها الفرعية", () => {
    for (const host of [
      "euronews.com",
      "images.euronews.com",
      "images.nu.nl",
      "images.cdn.nos.nl",
      "media.wired.com",
      "cdn.arstechnica.net",
      "cdn.sananews.sy",
      "www.syria.tv",
      "assets.zyrosite.com",
      "scontent-ams4-1.xx.fbcdn.net",
      "abc.public.blob.vercel-storage.com",
    ]) {
      expect(isMediaProxyAllowed(host), host).toBe(true);
    }
  });

  it("يرفض النطاقات غير المدرجة ولا يقع في فخ اللواحق", () => {
    for (const host of ["example.com", "notnu.nl", "nu.nl.evil.com", "cdn.arstechnica.net.evil.org", ""]) {
      expect(isMediaProxyAllowed(host), host).toBe(false);
    }
  });

  it("يفحص الروابط الكاملة: يرفض غير http(s) والروابط غير الصالحة", () => {
    expect(isMediaProxyAllowedUrl("https://cdn.arstechnica.net/a.jpg")).toBe(true);
    expect(isMediaProxyAllowedUrl("http://www.syria.tv/a.jpg")).toBe(true);
    expect(isMediaProxyAllowedUrl("https://news.example.org/a.jpg")).toBe(false);
    expect(isMediaProxyAllowedUrl("ftp://images.nu.nl/a.jpg")).toBe(false);
    expect(isMediaProxyAllowedUrl("data:image/svg+xml;utf8,abc")).toBe(false);
    expect(isMediaProxyAllowedUrl("not a url")).toBe(false);
    expect(isMediaProxyAllowedUrl(null)).toBe(false);
  });

  it("تغطي القائمة نطاقات الصور الواردة في قاعدة الأخبار (arstechnica.net وsananews.sy وsyria.tv)", () => {
    expect(MEDIA_PROXY_DOMAINS).toEqual(
      expect.arrayContaining(["arstechnica.net", "sananews.sy", "syria.tv"])
    );
  });
});
