import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { extractAnyFacebookPostId, isExpiringCdnUrl } from "../facebook-media-heal";
import { sanitizeArticleHtml } from "../sanitize-html";

describe("facebook-media-heal helpers", () => {
  it("يستخرج معرّف منشور فيسبوك الرقمي أو بصيغة pfbid", () => {
    expect(
      extractAnyFacebookPostId("https://www.facebook.com/122128429605143384/posts/122145624339143384")
    ).toBe("122145624339143384");
    expect(
      extractAnyFacebookPostId("https://www.facebook.com/DeSyrischeGemeenschapInNederland/posts/pfbid02abcXYZ")
    ).toBe("pfbid02abcXYZ");
    expect(extractAnyFacebookPostId("https://example.com/news/1")).toBeNull();
  });

  it("يميّز روابط fbcdn المؤقتة عن الروابط الدائمة", () => {
    expect(isExpiringCdnUrl("https://scontent-ams4-1.xx.fbcdn.net/v/t39.30808-6/img.jpg?oe=123")).toBe(true);
    expect(isExpiringCdnUrl("https://xyz.public.blob.vercel-storage.com/sync/a.jpg")).toBe(false);
    expect(isExpiringCdnUrl("/images/news/a.webp")).toBe(false);
    expect(isExpiringCdnUrl(null)).toBe(false);
  });
});

describe("sanitizeArticleHtml fbcdn proxy rewrite", () => {
  it("يمرّر صور fbcdn داخل متن المقال عبر /api/media", () => {
    const html = '<p>خبر</p><img src="https://scontent-ams2-1.xx.fbcdn.net/v/t39/a.jpg?oh=1&oe=2" alt="pic" />';
    const out = sanitizeArticleHtml(html);
    expect(out).toContain("/api/media?u=https%3A%2F%2Fscontent-ams2-1.xx.fbcdn.net");
    expect(out).not.toContain('src="https://scontent-ams2-1.xx.fbcdn.net');
  });

  it("يضيف referrerpolicy=no-referrer لصور المحتوى الخارجية حتى لا تُحجب بالـ hotlink", () => {
    const out = sanitizeArticleHtml('<p>خبر</p><img src="https://cdn.example.org/photo.jpg" alt="pic" />');
    expect(out).toContain('src="https://cdn.example.org/photo.jpg"');
    expect(out).toContain('referrerpolicy="no-referrer"');
    // الصورة المحلية لا تحتاج الخاصية
    const local = sanitizeArticleHtml('<img src="/images/news/a.webp" alt="local" />');
    expect(local).not.toContain("referrerpolicy");
  });
});

describe("GET /api/placeholder", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("يرجع SVG للمتصفح حتى تظهر العربية بخطوط النظام بلا توفو", async () => {
    const { GET } = await import("@/app/api/placeholder/route");
    const req = new NextRequest("http://localhost/api/placeholder?title=خبر%20عربي&category=أخبار%20الجالية", {
      headers: { accept: "image/avif,image/webp,image/svg+xml,image/*,*/*;q=0.8" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    const body = await res.text();
    expect(body).toContain("خبر عربي");
  });

  it("يرجع PNG نظيفاً بلا مربعات توفو عند format=png مع عنوان عربي", async () => {
    const { GET } = await import("@/app/api/placeholder/route");
    const req = new NextRequest("http://localhost/api/placeholder?format=png&title=خبر%20عربي&category=أخبار%20الجالية");
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
  }, 15_000);
});
