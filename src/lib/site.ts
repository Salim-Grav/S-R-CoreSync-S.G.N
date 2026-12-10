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
const FALLBACK = "https://sgn-drab.vercel.app";

function isLocal(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(url.trim());
}

function stripTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function resolveSiteUrl(): string {
  // 1) عنوان الإنتاج الرسمي الذي يوفّره Vercel تلقائياً (بلا بادئة https)
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProd) return `https://${stripTrailingSlash(vercelProd)}`;

  // 2) متغيّرات أخرى يوفّرها Vercel (روابط النشر/المعاينة)
  const vercelUrl = process.env.VERCEL_URL;
  if (vercelUrl) return `https://${stripTrailingSlash(vercelUrl)}`;

  // 3) قيمة يدوية — تُقبل فقط إن لم تكن محلية
  const manual = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (manual && !isLocal(manual)) return stripTrailingSlash(manual);

  // 4) الافتراضي الإنتاجي
  return FALLBACK;
}

export const SITE_URL = resolveSiteUrl();

/** يبني رابطاً مطلقاً انطلاقاً من مسار داخلي */
export function siteUrl(path = "/"): string {
  if (!path) return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
