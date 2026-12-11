/**
 * قائمة المسارات/النطاقات المسموح تحسين صورها عبر `next/image`.
 *
 * قواعد مهمة (تعلّمناها بالتجربة):
 * 1) مسار محلي **يحمل `?query`** لا يمكن تحسينه: محسّن Next يرفض أي `localPatterns`
 *    بلا `search` مطابق تماماً → يرمي `Image with src ... is using a query string`
 *    فيسقط جزء الصفحة في المتصفح. لذلك `/api/media?u=...` و`/api/placeholder?...`
 *    تبقى `<img>` عادي (وهي أصلاً تُخدَّم WebP من كاش Vercel).
 * 2) `data:` (placeholders الـ SVG) لا يُحسَّن أبداً.
 * 3) الصور الخارجية تُحسَّن فقط إن كان نطاقها في `images.remotePatterns`
 *    بـ`next.config.mjs`؛ أي رابط آخر يعطي 400 ويختفي.
 */

/** نطاقات مطابقة تماماً */
const EXACT_HOSTS = new Set([
  "images.unsplash.com",
  "assets.zyrosite.com",
  "i.ytimg.com",
  "img.youtube.com",
  "images.cdn.nos.nl",
]);

/** نطاقات مسموحة مع كل نطاقاتها الفرعية (`**.example.com`) */
const SUFFIX_HOSTS = [
  "sy-nl.org",
  "fbcdn.net",
  "facebook.com",
  "public.blob.vercel-storage.com",
  "vercel-storage.com",
  "googleusercontent.com",
];

/** مسارات API محلية تُخدَّم ديناميكياً بـquery — محسّن الصور يرفضها */
const NON_OPTIMIZABLE_PREFIXES = ["/api/"];

export function isOptimizableImageSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  // data: (SVG placeholder مضمّن) — المتصفح يرسمه مباشرة، لا نمرّره للمحسّن
  if (src.startsWith("data:")) return false;

  // مسار محلي: الملفات داخل public/ يخدمها نفس النطاق، لكن دون query string
  if (src.startsWith("/")) {
    if (src.startsWith("//")) return false;
    if (src.includes("?")) return false;
    return !NON_OPTIMIZABLE_PREFIXES.some((p) => src.startsWith(p));
  }

  if (!src.startsWith("https://")) return false;

  try {
    const { hostname } = new URL(src);
    if (EXACT_HOSTS.has(hostname)) return true;
    return SUFFIX_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}
