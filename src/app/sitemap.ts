import { MetadataRoute } from 'next';
import { prisma } from '@/lib/db';
import { SITE_URL } from '@/lib/site';
import { isFeatureEnabled } from '@/lib/feature-flags';

export const dynamic = 'force-dynamic';

const LOCALES = ["ar", "en", "nl"] as const;

/** مسار داخلي حسب اللغة (العربية بلا بادئة لأن localePrefix=as-needed). */
function localePath(locale: string, path: string): string {
  const clean = path === "/" ? "" : path;
  if (locale === "ar") return clean || "/";
  return `/${locale}${clean || ""}`;
}

/**
 * خريطة الموقع: كانت تعرض 4 مسارات فقط بالعربية، بلا نسخ /en و/nl وبلا hreflang،
 * فكانت النسخ المترجمة تُفهرس ضعيفاً. الآن كل مسار له ثلاث نسخ + بدائل لغوية.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL.replace(/\/+$/, "");
  const now = new Date();

  const staticPaths = ["/", "/news", "/about", "/contact", "/events", "/gallery"];
  // الخدمات المتوقفة مؤقتاً (قائمة الخدمات والخطط) لا تُدرج في خريطة الموقع حتى تفعيلها
  if (await isFeatureEnabled("services_mega_menu")) staticPaths.push("/services");
  if (await isFeatureEnabled("pricing")) staticPaths.push("/pricing");

  const staticRoutes: MetadataRoute.Sitemap = staticPaths.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: base + localePath(locale, path),
      lastModified: now,
      alternates: {
        languages: Object.fromEntries(
          LOCALES.map((l) => [l, base + localePath(l, path)])
        ),
      },
    }))
  );

  let posts: Array<{ slug: string | null; locale: string; updatedAt: Date }> = [];
  try {
    posts = await prisma.post.findMany({
      where: { published: true },
      select: { slug: true, locale: true, updatedAt: true },
    });
  } catch {
    // تجاهل الخطأ أثناء عملية البناء (Build) على Vercel
  }

  const postRoutes: MetadataRoute.Sitemap = posts
    .filter((p) => !!p.slug)
    .map((p) => {
      const slug = encodeURIComponent(p.slug as string);
      const locale = LOCALES.includes(p.locale as (typeof LOCALES)[number]) ? p.locale : "ar";
      return {
        url: base + localePath(locale, `/news/${slug}`),
        lastModified: p.updatedAt,
      };
    });

  return [...staticRoutes, ...postRoutes];
}
