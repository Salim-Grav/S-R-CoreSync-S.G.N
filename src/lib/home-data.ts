import { prisma } from "@/lib/db";
import { isPureLocaleText, localizeCategory } from "@/lib/language-guard";
import { dedupePosts } from "@/lib/post-dedup";

export const HOME_LIST_SELECT = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  image: true,
  videoId: true,
  category: true,
  source: true,
  newsCategory: true,
  isPinned: true,
  sourceLabel: true,
  featured: true,
  views: true,
  locale: true,
  tags: true,
  createdAt: true,
  author: { select: { name: true } },
} as const;

export interface HomeData {
  communityPosts: any[];
  syriaPosts: any[];
  generalPosts: any[];
  videoPosts: any[];
  posts: any[];
  renderedAt: number;
}

/**
 * جلب بيانات الصفحة الرئيسية لمنطقة (locale) معيّنة.
 * مشتركة بين `src/app/page.tsx` (الجذر) و `src/app/[locale]/page.tsx` حتى لا
 * تختلف البنية أو المصادر بين المسارين.
 */
export async function loadHomeData(locale: string): Promise<HomeData> {
  let communityPosts: any[] = [];
  let syriaPosts: any[] = [];
  let generalPosts: any[] = [];
  let videoPosts: any[] = [];

  try {
    const [rawCommunityPosts, rawSyriaPosts, rawGeneralPosts, rawVideoPosts] = await Promise.all([
      prisma.post.findMany({
        // الأولوية لأخبار الجالية السورية أولاً مع تثبيت الأهم
        where: { published: true, locale, newsCategory: "community", source: { not: "youtube" } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        where: { published: true, locale, newsCategory: "syria", source: { not: "youtube" } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        where: { published: true, locale, newsCategory: "partner_general", source: { not: "youtube" } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        where: { published: true, source: "youtube", locale },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: HOME_LIST_SELECT,
      }),
    ]);

    const { resolveImage } = await import("@/lib/image-fallback");

    // Enforce strict language isolation: Arabic must have Arabic chars, En/Nl must NOT
    // ثم إزالة النسخ المكررة قبل أي تقطيع — لا نعرض نفس الخبر في قسمين.
    communityPosts = dedupePosts(rawCommunityPosts.filter((p) => isPureLocaleText(p.title, locale)))
      .map((p) => ({
        ...p,
        image: resolveImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
      }))
      .slice(0, 16);

    syriaPosts = dedupePosts(rawSyriaPosts.filter((p) => isPureLocaleText(p.title, locale)))
      .map((p) => ({
        ...p,
        image: resolveImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
      }))
      .slice(0, 8);

    generalPosts = dedupePosts(rawGeneralPosts.filter((p) => isPureLocaleText(p.title, locale)))
      .map((p) => ({
        ...p,
        image: resolveImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
      }))
      .slice(0, 8);

    videoPosts = dedupePosts(rawVideoPosts.filter((p) => isPureLocaleText(p.title, locale)))
      .map((p) => ({
        ...p,
        image: resolveImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
      }))
      .slice(0, 6);
  } catch (e) {
    console.error("[Home] Failed to fetch posts:", e);
  }

  // أولوية الواجهة الرئيسية لأخبار الجالية، مع استكمال من العام عند الحاجة في الأقسام غير العربية
  const posts = communityPosts.length >= 6 ? communityPosts : [...communityPosts, ...syriaPosts, ...generalPosts].slice(0, 16);

  // Single time reference for SSR and hydration (prevents relative-time mismatch).
  const renderedAt = Date.now();

  return { communityPosts, syriaPosts, generalPosts, videoPosts, posts, renderedAt };
}
