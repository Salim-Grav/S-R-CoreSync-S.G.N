/**
 * إعدادات الموقع المركزية (Central site configuration)
 *
 * مصدر واحد للحقيقة بالنسبة لرابط الموقع العام.
 *
 * 🚨 لماذا هذا الترتيب؟
 * كان `NEXT_PUBLIC_APP_URL` يأتي أولاً، وقيمته على Vercel كانت
 * `http://localhost:3000` (بقايا إعداد محلي) → كل الـ metadata على الإنتاج
 * صارت تشير إلى localhost: canonical وhreflang وog:url وsitemap.
 * الآن في الإنتاج نأخذ رابط Vercel الرسمي تلقائياً (متغيّر يوفّره Vercel نفسه)،
 * ونرفض أي قيمة محلية (localhost / 127.0.0.1) مهما كان مصدرها.
 */
const FALLBACK = "https://www.sy-nl.com";

function isLocal(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(url.trim());
}

function stripTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function resolveSiteUrl(): string {
  // 1) قيمة يدوية من متغيّرات البيئة — تُقبل فقط إن لم تكن محلية (نصق بين NEXT_PUBLIC_APP_URL و NEXT_PUBLIC_SITE_URL)
  const manual = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (manual && !isLocal(manual)) return stripTrailingSlash(manual);

  // 2) الافتراضي الإنتاجي للنطاق الرسمي (https://www.sy-nl.com)
  return FALLBACK;
}

export const SITE_URL = resolveSiteUrl();

/** يبني رابطاً مطلقاً انطلاقاً من مسار داخلي */
export function siteUrl(path = "/"): string {
  if (!path) return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
