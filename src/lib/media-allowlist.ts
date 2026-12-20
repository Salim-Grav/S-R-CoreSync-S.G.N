/**
 * قائمة نطاقات بروكسي الصور `/api/media` — مشتركة بين مسار الـ API و`image-fallback`.
 *
 * لماذا مشتركة؟
 * - `/api/media` يرفض أي نطاق غير مدرج هنا ويعيد التحويل إلى `/api/placeholder`
 *   (البطاقة الخضراء). فإذا مرّرت الواجهة صورةً من نطاق غير مدرج إلى البروكسي
 *   ظهرت صور صحيحة تماماً كبطاقة خضراء فارغة.
 * - لذلك `remoteMediaUrl` يمرّر عبر البروكسي النطاقات المدرجة فقط، ويعيد
 *   الروابط الخارجية الأخرى مباشرة إلى المتصفح (مع `referrerPolicy="no-referrer"`).
 *
 * ملاحظة أمنية: القائمة تمنع تحويل السيرفر إلى بروكسي مفتوح (SSRF)، فلا تُوسَّع
 * إلا بنطاقات مصادر الأخبار المعروفة.
 */
export const MEDIA_PROXY_DOMAINS = [
  "euronews.com",
  "nos.nl",
  "nu.nl",
  "tweakers.net",
  "techcrunch.com",
  "wired.com",
  "arstechnica.com",
  // صور arstechnica تُخدَّم من cdn.arstechnica.net (نطاق مختلف عن arstechnica.com)
  "arstechnica.net",
  "zyrosite.com",
  "youtube.com",
  "ytimg.com",
  "fbcdn.net",
  "vercel-storage.com",
  "sy-nl.org",
  // صور تحريرية افتراضية من Unsplash (تُمرّر عبر /api/media لتخزين مؤقت وتحويل WebP)
  "images.unsplash.com",
  // وكالة سانا (sana.sy) — صورها على cdn.sananews.sy
  "sananews.sy",
  "sana.sy",
  // التلفزيون السوري — صوره على syria.tv
  "syria.tv",
  // مصادر إضافية شائعة لأخبار سوريا والمنطقة
  "reuters.com",
  "bbc.com",
  "bbci.co.uk",
  "aljazeera.com",
  "aljazeera.net",
  "france24.com",
  "dw.com",
  "apnews.com",
  "afp.com",
  "gettyimages.com",
  "wikimedia.org",
  "wikipedia.org",
] as const;

/** هل المضيف (أو أحد نطاقاته الفرعية) مسموح بتمريره عبر `/api/media`؟ */
export function isMediaProxyAllowed(host: string): boolean {
  const value = String(host || "").toLowerCase().replace(/^www\./, "");
  if (!value) return false;
  return MEDIA_PROXY_DOMAINS.some((domain) => value === domain || value.endsWith(`.${domain}`));
}

/** هل الرابط الخارجي (http/https) لنطاق مسموح بتمريره عبر `/api/media`؟ */
export function isMediaProxyAllowedUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return isMediaProxyAllowed(url.hostname);
  } catch {
    return false;
  }
}
