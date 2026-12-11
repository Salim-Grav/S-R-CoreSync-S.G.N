import { describe, it, expect } from "vitest";
import { extractBestImageFromHtml, isArticleUrl } from "@/lib/sync/image-backfill";

/**
 * سبب هذه الاختبارات: كثير من خلاصات RSS لا تعطي صورة، وكان الخبر يُحفظ بلا
 * صورة للأبد. أضفنا زيارة واحدة لصفحة المصدر، وهذه الاختبارات تثبّت ترتيب
 * الأولوية وترفض الشعارات/الصور الصغيرة/روابط الخلاصات.
 */
describe("extractBestImageFromHtml", () => {
  it("يفضّل og:image على أي صورة أخرى", () => {
    const html = `
      <meta property="og:image" content="https://cdn.example.com/hero.jpg" />
      <article><img src="https://cdn.example.com/inline.jpg" width="800" /></article>`;
    expect(extractBestImageFromHtml(html)).toBe("https://cdn.example.com/hero.jpg");
  });

  it("يدعم ترتيب المحتوى قبل الخاصية، ويفكّ &amp;", () => {
    const html = `<meta content="https://cdn.example.com/a.jpg?x=1&amp;y=2" property="og:image">`;
    expect(extractBestImageFromHtml(html)).toBe("https://cdn.example.com/a.jpg?x=1&y=2");
  });

  it("يستخدم twitter:image عند غياب og:image", () => {
    const html = `<meta name="twitter:image" content="https://cdn.example.com/tw.jpg">`;
    expect(extractBestImageFromHtml(html)).toBe("https://cdn.example.com/tw.jpg");
  });

  it("يأخذ أول صورة داخل <article> ويتخطّى الشعارات والصور الصغيرة", () => {
    const html = `
      <header><img src="https://cdn.example.com/logo.png" width="120" height="40" /></header>
      <article>
        <img src="https://cdn.example.com/icon.png" width="32" height="32" />
        <img src="https://cdn.example.com/real-photo.jpg" width="1200" height="675" />
        <img src="https://cdn.example.com/second.jpg" width="1200" height="675" />
      </article>`;
    expect(extractBestImageFromHtml(html)).toBe("https://cdn.example.com/real-photo.jpg");
  });

  it("يدعم data-src (lazy loading) ويتجاهل data: والروابط النسبية", () => {
    const html = `<article>
      <img src="data:image/gif;base64,R0lGOD" data-src="https://cdn.example.com/lazy.jpg" />
      <img src="/relative.jpg" />
    </article>`;
    expect(extractBestImageFromHtml(html)).toBe("https://cdn.example.com/lazy.jpg");
  });

  it("يرفض الشعارات وأيقونات المشاركة والصور الافتراضية", () => {
    const html = `
      <meta property="og:image" content="https://cdn.example.com/site-logo.png" />
      <meta name="twitter:image" content="https://cdn.example.com/share-icon.png" />
      <article><img src="https://cdn.example.com/default-image.jpg" width="800" /></article>`;
    expect(extractBestImageFromHtml(html)).toBeNull();
  });

  it("يرجّع null لصفحة بلا صور", () => {
    expect(extractBestImageFromHtml("<html><body><p>text</p></body></html>")).toBeNull();
    expect(extractBestImageFromHtml("")).toBeNull();
  });
});

describe("isArticleUrl", () => {
  it("يقبل صفحات الأخبار", () => {
    expect(isArticleUrl("https://www.euronews.com/2025/01/01/story")).toBe(true);
    expect(isArticleUrl("https://nos.nl/artikel/12345-iets")).toBe(true);
  });

  it("يرفض خلاصات RSS والروابط غير الصالحة والصفحة الرئيسية", () => {
    expect(isArticleUrl("https://example.com/rss")).toBe(false);
    expect(isArticleUrl("https://example.com/feed/")).toBe(false);
    expect(isArticleUrl("https://example.com/?feed=news")).toBe(false);
    expect(isArticleUrl("https://example.com/")).toBe(false);
    expect(isArticleUrl("/relative/path")).toBe(false);
    expect(isArticleUrl(null)).toBe(false);
  });

  it("يرفض صفحات الشبكات الاجتماعية (لا تكشف صورة للزوّار المجهولين)", () => {
    expect(isArticleUrl("https://www.facebook.com/122128429605143384/posts/122125343799143384")).toBe(false);
    expect(isArticleUrl("https://instagram.com/p/abc")).toBe(false);
    expect(isArticleUrl("https://youtu.be/abc")).toBe(false);
    expect(isArticleUrl("https://x.com/user/status/1")).toBe(false);
  });
});
