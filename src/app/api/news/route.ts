import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { authOptions } from "@/lib/auth";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";
import { dedupePosts } from "@/lib/post-dedup";
import { sanitizeArticleHtml } from "@/lib/sanitize-html";
import { POST_NEWS_CATEGORIES } from "@/lib/news-origin";
import { localizeSourceLabel } from "@/lib/source-label";

export const dynamic = "force-dynamic";

// البيانات تتغيّر بعد كل مزامنة — أي كاش هنا يعطي انطباعاً كاذباً بتأخر النشر.
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

// 🔐 منع تضخيم عدّاد مشاهدات الأخبار بطلبات آلية (الحد سخي ليكفي التصفح الطبيعي)
const newsLimiter = createSharedRateLimiter({ maxRequests: 120, windowMs: 60_000, name: "news-list", failClosed: true });

// الحقول المُرجَعة في قوائم الأخبار (بدون content لتقليل حجم الاستجابة)
const LIST_SELECT = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  summary: true,
  image: true,
  videoId: true,
  category: true,
  tags: true,
  source: true,
  featured: true,
  newsCategory: true,
  isPinned: true,
  sourceLabel: true,
  views: true,
  published: true,
  locale: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { name: true } },
} as const;

export async function GET(req: NextRequest) {
  const limited = await tooManyShared(newsLimiter, clientKey(req));
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const newsCategory = searchParams.get("newsCategory");
  const slug = searchParams.get("slug");
  const featured = searchParams.get("featured");
  const limit = Math.min(Number(searchParams.get("limit")) || 20, 100);
  const offset = Number(searchParams.get("offset")) || 0;
  const search = searchParams.get("search");
  const video = searchParams.get("video") === "true";
  const locale = searchParams.get("locale") || "ar";
  // عنوان بديل: خبر عربي بلا صف ترجمة لكن لديه `titleNl`/`titleEn` قديم ⇒ يظهر في
  // قائمة /nl أو /en بعنوانه المترجم (بلا مقتطف عربي) بدل أن يختفي تماماً.
  const titleField = locale === "nl" ? "titleNl" : locale === "en" ? "titleEn" : null;
  const useFallbackTitles = Boolean(titleField) && searchParams.get("fallbackTitles") === "true";

  try {
    // طلب مقال واحد بالـ slug ← نرجع content كاملاً
    if (slug) {
      const post = await prisma.post.findFirst({
        where: { slug, published: true },
        include: { author: { select: { name: true } } },
      });
      if (!post) return NextResponse.json({ error: "not found" }, { status: 404 });

      // 🔒 العزل اللغوي: لا نُسلّم مقالاً عربياً لطلب قسم إنجليزي/هولندي.
      const requestedLocale = searchParams.get("locale");
      if (requestedLocale && post.locale && requestedLocale !== post.locale) {
        return NextResponse.json({ error: "not found" }, { status: 404 });
      }

      const { resolveApiImage } = await import("@/lib/image-fallback");
      const { localizeCategory } = await import("@/lib/language-guard");
      const resolvedPost = {
        ...post,
        image: resolveApiImage(post.image, post.title, post.category),
        // التصنيف مخزّن عربياً دائماً («أخبار الجالية»...) — يُعرَّب حسب لغة القسم.
        category: localizeCategory(post.category || "", requestedLocale || post.locale || "ar"),
        sourceLabel: localizeSourceLabel(post.sourceLabel, requestedLocale || post.locale || "ar"),
        content: sanitizeArticleHtml(post.content),
      };

      // 🔐 محتوى الأعضاء: كان يُرجع كاملاً لأي زائر يعرف الـ slug (تجاوز الاشتراك).
      if (post.membersOnly) {
        const session = await getServerSession(authOptions);
        if (!session?.user) {
          resolvedPost.content = "";
          Object.assign(resolvedPost, { locked: true });
        }
      }

      // تحديث المشاهدات بشكل غير متزامن (لا يحجب الاستجابة)
      prisma.post.update({ where: { id: post.id }, data: { views: { increment: 1 } } }).catch(() => {});
      return NextResponse.json(resolvedPost, { headers: NO_STORE });
    }
    // فلترة حسب اللغة
    const where: any = {
      published: true,
    };
    if (category) where.category = category;
    if (newsCategory && POST_NEWS_CATEGORIES.includes(newsCategory as any)) {
      where.newsCategory = newsCategory;
    }
    if (featured === "true") where.featured = true;
    if (video) where.source = "youtube";
    const and: any[] = [];
    if (search) and.push({
      OR: [
        { title: { contains: search } },
        { excerpt: { contains: search } },
      ],
    });
    if (useFallbackTitles && titleField) {
      // صف مترجم كامل، أو صف عربي يحمل عنواناً مترجماً قديماً
      and.push({ OR: [{ locale }, { locale: "ar", [titleField]: { not: null } }] });
    } else {
      where.locale = locale;
    }
    if (and.length > 0) where.AND = and;

    // نجلب من البداية حتى (offset + نافذة أمان) ثم نُطبّق الفلترة اللغوية وإزالة
    // التكرار قبل التقطيع — التقطيع في الاستعلام قبل الفلترة كان يسبّب انزياح الصفحات وتكرارها.
    const windowSize = Math.min(offset + Math.max(limit * 3, 60), 1000);
    const select = useFallbackTitles
      ? { ...LIST_SELECT, titleNl: true, titleEn: true }
      : LIST_SELECT;
    const [rawPosts, rawTotal] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: windowSize,
        select,
      }),
      prisma.post.count({ where }),
    ]);

    const { isPureLocaleText, localizeCategory } = await import("@/lib/language-guard");
    const { resolveApiImage } = await import("@/lib/image-fallback");

    // تُستبدل عناوين الأخبار العربية غير المترجمة بعنوانها القديم المترجم، ويُحذف
    // المقتطف/الملخص/الوسوم العربية حتى لا يظهر أي نص عربي في صفحة /nl أو /en.
    const localizedRaw = rawPosts.map((p: any) => {
      const translated = useFallbackTitles && titleField ? p[titleField] : null;
      if (!translated) return p;
      return { ...p, title: translated, excerpt: null, summary: null, tags: null };
    });

    const uniquePosts = dedupePosts(localizedRaw.filter((p: any) => isPureLocaleText(p.title, locale)));
    const posts = uniquePosts.slice(offset, offset + limit).map((p: any) => {
      const { titleNl, titleEn, ...rest } = p;
      void titleNl;
      void titleEn;
      return {
        ...rest,
        image: resolveApiImage(p.image, p.title, p.category),
        category: localizeCategory(p.category || "", locale),
        sourceLabel: localizeSourceLabel(p.sourceLabel, locale),
      };
    });

    const total = rawPosts.length < windowSize ? uniquePosts.length : rawTotal;

    return NextResponse.json(
      { posts, total, limit, offset },
      { headers: NO_STORE }
    );
  } catch (error) {
    logger.error("API/news", error);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}
