import { prisma } from "@/lib/db";
import { isPureLocaleText, localizeCategory } from "@/lib/language-guard";
import { dedupePosts } from "@/lib/post-dedup";
import { localizeSourceLabel } from "@/lib/source-label";
import { isSyriaInternalNews } from "@/lib/news-origin";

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

// الفئات التي يجب استبعادها من «أخبار الجالية» (رياضة، تكنولوجيا)
const EXCLUDED_FROM_COMMUNITY = ["رياضة", "تكنولوجيا", "تقنية"] as const; // i18n-ignore — قيم تصنيف مخزّنة في قاعدة البيانات

// الفئات التي يجب استبعادها من «أخبار هولندا/العامة» (رياضة، تكنولوجيا)
const EXCLUDED_FROM_GENERAL = ["رياضة", "تكنولوجيا", "تقنية"] as const; // i18n-ignore — قيم تصنيف مخزّنة في قاعدة البيانات

/**
 * جلب بيانات الصفحة الرئيسية لمنطقة (locale) معيّنة.
 * مشتركة بين `src/app/page.tsx` (الجذر) و `src/app/[locale]/page.tsx` حتى لا
 * تختلف البنية أو المصادر بين المسارين.
 * 
 * تم تحسين الفلترة:
 * - أخبار الجالية تستبعد الرياضة والتقنية
 * - أخبار هولندا/العامة تستبعد الرياضة والتقنية
 * - منع التكرار عبر Set مشترك لـ ID والـ URL
 * - أخبار سوريا تستبعد الأخبار الأجنبية/العالمية (مثل كولومبيا، الهند، الصين، أمريكا)
 *   حتى لو نُشرت عبر مصدر سوري — تُعرض فقط الأخبار الداخلية السورية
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
        // استبعاد رياضة وتكنولوجيا من «أخبار الجالية»
        where: {
          published: true,
          locale,
          newsCategory: "community",
          source: { not: "youtube" },
          category: { notIn: EXCLUDED_FROM_COMMUNITY },
        },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        where: { published: true, locale, newsCategory: "syria", source: { not: "youtube" } },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        // استبعاد رياضة وتكنولوجيا من «أخبار هولندا/العامة»
        where: {
          published: true,
          locale,
          newsCategory: "partner_general",
          source: { not: "youtube" },
          category: { notIn: EXCLUDED_FROM_GENERAL },
        },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
        take: 40,
        select: HOME_LIST_SELECT,
      }),
      prisma.post.findMany({
        where: { published: true, source: "youtube", locale },
        orderBy: { publishedAt: "desc" },
        take: 20,
        select: HOME_LIST_SELECT,
      }),
    ]);

    const { resolveImage } = await import("@/lib/image-fallback");

    // ❤️‍🔥 مشاركة Set للتحقق من التكرار عبر جميع الأقسام (الهوية + URL الصورة)
    // الهوية: postId دائرة؟ لا، نستخدم slug أو id
    const globalSeen = new Set<string>();
    const globalSeenImages = new Set<string>();

    const processAndDeduplicate = (
      rawList: any[],
      locale: string,
      targetArray: any[],
      maxItems: number,
      strictSyriaInternal: boolean = false
    ) => {
      const filtered = rawList.filter((p) => isPureLocaleText(p.title, locale));
      const syriaFiltered = strictSyriaInternal
        ? filtered.filter((p) => isSyriaInternalNews(p.title, p.excerpt || ""))
        : filtered;
      const deduped = dedupePosts(syriaFiltered);
      const mapped = deduped.map((p) => ({
        ...p,
        image: resolveImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
        sourceLabel: localizeSourceLabel(p.sourceLabel, locale),
      }));

      for (const p of mapped) {
        const key = p.id || p.slug;
        const imgUrl = p.image;
        if (!key || globalSeen.has(key)) continue;
        if (imgUrl && globalSeenImages.has(imgUrl)) continue;
        globalSeen.add(key);
        if (imgUrl) globalSeenImages.add(imgUrl);
        targetArray.push(p);
        if (targetArray.length >= maxItems) break;
      }
    };

    processAndDeduplicate(rawCommunityPosts, locale, communityPosts, 16);
    processAndDeduplicate(rawSyriaPosts, locale, syriaPosts, 8, true);
    processAndDeduplicate(rawGeneralPosts, locale, generalPosts, 8);
    processAndDeduplicate(rawVideoPosts, locale, videoPosts, 6);

  } catch (e) {
    console.error("[Home] Failed to fetch posts:", e);
  }

  // أولوية الواجهة الرئيسية لأخبار الجالية، مع استكمال من العام عند الحاجة في الأقسام غير العربية
  const posts = communityPosts.length >= 6 ? communityPosts : [...communityPosts, ...syriaPosts, ...generalPosts].slice(0, 16);

  // Single time reference for SSR and hydration (prevents relative-time mismatch).
  const renderedAt = Date.now();

  return { communityPosts, syriaPosts, generalPosts, videoPosts, posts, renderedAt };
}