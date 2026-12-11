import { describe, it, expect } from "vitest";
import { isOptimizableImageSrc } from "@/lib/image-allowlist";

/**
 * سبب هذه الاختبارات: تمرير مسار يرفضه محسّن Next (query string أو نطاق غير
 * مسجَّل) إلى `next/image` **يرمي استثناءً في المتصفح** ويُسقط شجرة React كلها
 * (ظهر فعلياً كصفحة «This page couldn't load»). أي صورة لا تلبّي هذه الشروط
 * يجب أن تبقى `<img>` عادي.
 */
describe("isOptimizableImageSrc", () => {
  it("يقبل ملفات public المحلية الثابتة", () => {
    expect(isOptimizableImageSrc("/logo.png")).toBe(true);
    expect(isOptimizableImageSrc("/images/board/ahmad_alharfi.jpg")).toBe(true);
    expect(isOptimizableImageSrc("/uploads/gallery/photo.webp")).toBe(true);
  });

  it("يرفض المسارات المحلية التي تحمل query string (بروكسي الوسائط والبدائل)", () => {
    expect(
      isOptimizableImageSrc("/api/media?u=https%3A%2F%2Fimages.cdn.nos.nl%2Fx.webp")
    ).toBe(false);
    expect(isOptimizableImageSrc("/api/placeholder?title=news")).toBe(false);
    expect(isOptimizableImageSrc("/logo.png?v=2")).toBe(false);
  });

  it("يرفض data: (placeholders الـ SVG) والمسارات البديلة //", () => {
    expect(isOptimizableImageSrc("data:image/svg+xml;utf8,%3Csvg%3E")).toBe(false);
    expect(isOptimizableImageSrc("//cdn.example.com/a.jpg")).toBe(false);
  });

  it("يقبل النطاقات المسجّلة في images.remotePatterns", () => {
    expect(isOptimizableImageSrc("https://i.ytimg.com/vi/abc/hqdefault.jpg")).toBe(true);
    expect(isOptimizableImageSrc("https://images.unsplash.com/photo-1?w=800")).toBe(true);
    expect(isOptimizableImageSrc("https://scontent.xx.fbcdn.net/v/t1/a.jpg")).toBe(true);
    expect(isOptimizableImageSrc("https://abc.public.blob.vercel-storage.com/a.png")).toBe(true);
    expect(isOptimizableImageSrc("https://www.sy-nl.org/a.jpg")).toBe(true);
  });

  it("يرفض النطاقات غير المسموحة و http غير المشفّر", () => {
    expect(isOptimizableImageSrc("https://example.com/a.jpg")).toBe(false);
    expect(isOptimizableImageSrc("http://images.unsplash.com/photo-1")).toBe(false);
    expect(isOptimizableImageSrc("https://evil-fbcdn.net.attacker.com/a.jpg")).toBe(false);
  });

  it("يرفض القيم الفارغة", () => {
    expect(isOptimizableImageSrc(null)).toBe(false);
    expect(isOptimizableImageSrc(undefined)).toBe(false);
    expect(isOptimizableImageSrc("")).toBe(false);
  });
});
