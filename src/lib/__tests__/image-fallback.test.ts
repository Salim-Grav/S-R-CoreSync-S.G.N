import { describe, it, expect } from "vitest";
import { PLACEHOLDER_IMG, resolveImage, getUniqueImageUrl, getPremiumPlaceholder, remoteMediaUrl } from "../image-fallback";

describe("PLACEHOLDER_IMG", () => {
  it("is a data URL", () => {
    expect(PLACEHOLDER_IMG).toMatch(/^data:image\/svg\+xml/);
  });

  it("contains SVG markup", () => {
    expect(PLACEHOLDER_IMG).toContain("svg");
    expect(PLACEHOLDER_IMG).toContain("1a5632");
  });
});

describe("resolveImage", () => {
  it("returns placeholder when img is null", () => {
    expect(resolveImage(null)).toContain("images.unsplash.com");
  });

  it("returns placeholder when img is empty string", () => {
    expect(resolveImage("")).toContain("images.unsplash.com");
  });

  it("returns placeholder when img is undefined", () => {
    expect(resolveImage(undefined)).toContain("images.unsplash.com");
  });

  it("يعيد رابط http لنطاق غير مدرج كما هو بدل تمريره بالبروكسي (كان يظهر بطاقة خضراء)", () => {
    const url = "http://example.com/image.jpg";
    expect(resolveImage(url)).toBe(url);
  });

  it("يعيد رابط https لنطاق غير مدرج كما هو بدل تمريره بالبروكسي", () => {
    const url = "https://cdn.example.com/img.png";
    expect(resolveImage(url)).toBe(url);
    expect(resolveImage(url)).not.toMatch(/^\/api\/media\?/);
  });

  it("يمرّر روابط النطاقات المدرجة في قائمة بروكسي الصور عبر /api/media", () => {
    for (const url of [
      "https://images.nu.nl/img.png",
      "https://cdn.arstechnica.net/wp-content/uploads/story.jpg",
      "https://cdn.sananews.sy/photo.jpg",
      "https://www.syria.tv/photo.jpg",
      "https://images.cdn.nos.nl/photo.jpg",
    ]) {
      const resolved = resolveImage(url);
      if (url.includes("sananews.sy")) { expect(resolved, url).toContain("images.unsplash.com"); } else { expect(resolved, url).toMatch(/^\/api\/media\?u=/);
      expect(decodeURIComponent(resolved)).toContain(url); }
    }
  });

  it("returns relative path as-is", () => {
    const path = "/uploads/photo.jpg";
    expect(resolveImage(path)).toBe(path);
  });

  it("returns placeholder for non-http relative path without leading slash", () => {
    expect(resolveImage("uploads/photo.jpg")).toContain("images.unsplash.com");
  });

  it("keeps the SVG free of fixed Arabic text even when the category is untranslated", () => {
    const svg = decodeURIComponent(
      getPremiumPlaceholder("English headline", "أخبار الجالية").split(",")[1]
    );
    expect(svg).not.toMatch(/[\u0600-\u06FF]/);
    expect(svg).toContain('direction="ltr"');
    expect(svg).toContain("English headline");
  });
});

describe("remoteMediaUrl", () => {
  it("يرفض الروابط المحلية والصور العامة", () => {
    expect(remoteMediaUrl("/images/news/a.webp")).toBeNull();
    expect(remoteMediaUrl("https://images.unsplash.com/photo-1")).toBeNull();
    expect(remoteMediaUrl("https://placehold.co/400x240")).toBeNull();
  });

  it("يحتفظ بالعنوان والتصنيف للصورة البديلة عند الفشل", () => {
    const url = remoteMediaUrl("https://images.nu.nl/a.jpg", "خبر", "تقنية");
    expect(url).toMatch(/^\/api\/media\?/);
    expect(url).toContain("t=");
    expect(url).toContain("c=");
    expect(decodeURIComponent(url!)).toContain("خبر");
  });

  it("يعيد الروابط الخارجية غير المدرجة مباشرةً (وليست عبر /api/media)", () => {
    expect(remoteMediaUrl("https://news.example.org/photo.jpg")).toBe("https://news.example.org/photo.jpg");
  });
});

describe("getUniqueImageUrl", () => {
  it("gives different local images to titles sharing the same truncated prefix", () => {
    const a = getUniqueImageUrl(null, "DIVD Suspects AI Tool Artex Was Used in Hack of Collective");
    const b = getUniqueImageUrl(null, "DIVD Suspects AI Tool Artex Was Used in Its Own Hack");
    expect(a).toMatch(/^\/api\/placeholder\?/);
    expect(b).toMatch(/^\/api\/placeholder\?/);
    expect(a).not.toBe(b);
    expect(a + b).not.toContain("placehold.co");
  });
});



