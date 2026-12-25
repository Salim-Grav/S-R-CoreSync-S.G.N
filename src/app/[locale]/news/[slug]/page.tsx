import { Metadata } from "next";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { Link } from "@/i18n/routing";
import { getTranslations } from "next-intl/server";
import { Calendar, Clock, Eye, User, ChevronRight, ArrowLeft } from "lucide-react";
import { ArticleActions } from "@/components/article-actions";
import { CommentSection } from "@/components/comment-section";
import { formatDate } from "@/lib/date";
import { formatLocalizedDigits, localizeCategory } from "@/lib/language-guard";
import { localizeAuthor, defaultAuthor } from "@/lib/author-name";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ArticleContent } from "@/components/article-content";
import { PartnerNewsNotice } from "@/components/news/partner-news-notice";
import { resolveImage } from "@/lib/image-fallback";
import SafeImage from "@/components/ui/safe-image";
import NewsImageFrame from "@/components/ui/news-image-frame";
import { SITE_URL, siteUrl } from "@/lib/site";

interface Props { params: Promise<{ locale: string; slug: string }> }

/** الرابط القانوني حسب اللغة: العربية بلا بادئة (as-needed) والإنجليزية/الهولندية ببادئة. */
function canonicalNewsPath(locale: string, slug: string): string {
  const encoded = encodeURIComponent(slug);
  return locale === "ar" ? `/news/${encoded}` : `/${locale}/news/${encoded}`;
}

/** إزالة وسوم HTML لحساب وقت القراءة الحقيقي بدل حساب الوسوم. */
function plainTextLength(html: string): number {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const post = await prisma.post.findFirst({
    where: { slug: decodedSlug, published: true },
    include: { author: { select: { name: true } } },
  });
  if (!post) {
    return { title: "المقال غير موجود", robots: { index: false, follow: false } };
  }

  const canonical = siteUrl(canonicalNewsPath(post.locale || "ar", decodedSlug));
  const image = siteUrl(resolveImage(post.image, post.title, post.category));

  // hreflang: نربط نسخ اللغات الثلاث عبر sourceKey (لكل لغة slug مختلف).
  const languages: Record<string, string> = {};
  if (post.sourceKey) {
    const siblings = await prisma.post.findMany({
      where: { sourceKey: post.sourceKey, published: true },
      select: { slug: true, locale: true },
    });
    for (const sibling of siblings) {
      if (sibling.slug) languages[sibling.locale] = siteUrl(canonicalNewsPath(sibling.locale, sibling.slug));
    }
  }
  languages[post.locale || "ar"] = canonical;

  return {
    metadataBase: new URL(SITE_URL),
    title: post.title,
    description: post.excerpt || post.title,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt || post.title,
      url: canonical,
      images: [{ url: image, width: 1200, height: 675, alt: post.title }],
      publishedTime: post.createdAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [localizeAuthor(post.author?.name, locale) || defaultAuthor(locale)],
      locale,
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt || post.title, images: [image] },
    alternates: { canonical, languages },
    // لغتان مختلفتان (مثال: مقال عربي عبر /en) → لا فهرسة، والـ canonical يشير للنسخة الصحيحة
    robots:
      post.membersOnly || (post.locale || "ar") !== locale
        ? { index: false, follow: true }
        : undefined,
  };
}

export default async function ArticlePage({ params }: Props) {
  const t = await getTranslations('newsDetail');
  const th = await getTranslations('common');
  const { locale, slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  // 🚨 العزل اللغوي: فتح خبر عربي عبر /en أو /nl (رابط قديم/مشاركة) كان يعرض نصاً عربياً.
  const preview = await prisma.post.findFirst({
    where: { slug: decodedSlug },
    select: { locale: true },
  });
  if (preview?.locale && preview.locale !== locale) {
    redirect(`/${preview.locale}/news/${encodeURIComponent(decodedSlug)}`);
  }

  const session = await getServerSession(authOptions);
  const isLoggedIn = !!session?.user;
  const post = await prisma.post.findFirst({
    where: { slug: decodedSlug, published: true },
    include: { author: { select: { name: true } } },
  });


  const dir = locale === "ar" ? "rtl" : "ltr";

  if (!post) return (
    <div dir={dir} className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{t('notFound')}</h2>
        <Link href="/" className="text-[#1a5632] hover:underline">{th('backToHome')}</Link>
      </div>
    </div>
  );

  const relatedEvent = post.relatedEventId
    ? await prisma.event.findFirst({ where: { id: post.relatedEventId, published: true } })
    : null;
  const relatedTask = post.relatedTaskId
    ? await prisma.task.findUnique({ where: { id: post.relatedTaskId } })
    : null;

  // زيادة المشاهدات بعد إرسال الرد (لا تعطّل العرض ولا تُسلسل قفل الكتابة على SQLite)
  after(() => {
    prisma.post.update({ where: { id: post.id }, data: { views: { increment: 1 } } }).catch(() => {});
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: post.title,
    description: post.excerpt,
    image: [siteUrl(resolveImage(post.image, post.title, post.category))],
    datePublished: post.createdAt.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: [{ "@type": "Person", name: localizeAuthor(post.author?.name, locale) || defaultAuthor(locale) }],
    publisher: { "@type": "Organization", name: t('publisher') },
    articleSection: post.category,
    inLanguage: locale,
    mainEntityOfPage: { "@type": "WebPage", "@id": siteUrl(canonicalNewsPath(locale, decodedSlug)) },
  };

  const imgSrc = resolveImage(post.image, post.title, post.category, "detail");
  const fallbackSrc = resolveImage(null, post.title, post.category);
  const canReadContent = !post.membersOnly || isLoggedIn;

  return (
    <div dir={dir} className="min-h-screen bg-gray-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-8">
        <Link href="/" className="inline-flex items-center gap-2 text-[#1a5632] hover:text-[#0f3d23] mb-6 text-sm">
          <ArrowLeft className="w-4 h-4" />
          <span>{th('backToHome')}</span>
        </Link>

        <article className="bg-white rounded-2xl overflow-hidden border shadow-sm">
          {!post.content.includes("youtube.com/embed") && (
            <div className="w-full aspect-[16/9] max-h-[70vh] overflow-hidden bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
              <NewsImageFrame
                src={imgSrc}
                fallbackSrc={fallbackSrc}
                alt={post.title}
                width={1200}
                height={675}
                loading="eager"
                className="absolute inset-0 w-full h-full"
              />
            </div>
          )}

          <div className="p-6 md:p-8 lg:p-10 w-full">
            <div className="flex items-center flex-wrap gap-2 mb-4">
              <Link href={`/news?category=${encodeURIComponent(post.category)}`} className="bg-[#1a5632] text-white text-xs font-bold px-2.5 py-1 rounded hover:bg-[#0f3d23] transition-colors">{localizeCategory(post.category, locale)}</Link>
              {post.tags?.split(",").filter((t: string) => {
                const clean = t.trim();
                return clean.length > 0 && !clean.startsWith("__");
              }).map((t: string) => (
                <span key={t} className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded">{t.trim()}</span>
              ))}
            </div>

            <div className="flex items-center flex-wrap gap-4 text-sm text-gray-500 mb-6 pb-6 border-b">
              <span className="flex items-center gap-1.5"><User className="w-4 h-4" />{localizeAuthor(post.author?.name, locale) || t('defaultAuthor')}</span>
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />{formatDate(post.createdAt, locale)}</span>
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" />{t('readTime', { minutes: formatLocalizedDigits(Math.max(1, Math.ceil(plainTextLength(post.content) / 800)), locale) })}</span>
              <span className="flex items-center gap-1.5"><Eye className="w-4 h-4" />{t('views', { count: formatLocalizedDigits(post.views || 0, locale) })}</span>
            </div>

            <PartnerNewsNotice
              source={post.source}
              sourceUrl={"sourceUrl" in post && typeof post.sourceUrl === "string" ? post.sourceUrl : null}
            />

            <ArticleContent
              originalTitle={post.title}
              originalExcerpt={post.excerpt}
              originalContent={canReadContent ? post.content : ""}
              locale={locale}
              isLoggedIn={isLoggedIn}
              membersOnly={post.membersOnly}
              tSource={t('source')}
              postSource={post.source}
            >
              {/* Related Event Card */}
              {relatedEvent && (
                <div className="mt-8 p-6 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-100 dark:border-emerald-900/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-emerald-800 font-bold bg-emerald-100/50 px-2 py-0.5 rounded">{t('relatedEvent')}</span>
                    <h4 className="font-bold text-gray-900 dark:text-white mt-2">{relatedEvent.title}</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">📍 {relatedEvent.location || "—"} | 📅 {formatDate(relatedEvent.date, locale)}</p>
                  </div>
                  <Link
                    href="/events"
                    className="px-5 py-2.5 bg-emerald-800 hover:bg-emerald-950 text-white font-bold rounded-xl text-xs transition-colors shrink-0"
                  >
                    {t('relatedEventRegister')}
                  </Link>
                </div>
              )}

              {/* Related Volunteer Task Card */}
              {relatedTask && (
                <div className="mt-8 p-6 bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-900/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-amber-800 font-bold bg-amber-100/50 px-2 py-0.5 rounded">{t('relatedTask')}</span>
                    <h4 className="font-bold text-gray-900 dark:text-white mt-2">{relatedTask.title}</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('relatedTaskDesc')}</p>
                  </div>
                  <Link
                    href="/tasks"
                    className="px-5 py-2.5 bg-amber-800 hover:bg-amber-950 text-white font-bold rounded-xl text-xs transition-colors shrink-0"
                  >
                    {t('volunteerNow')}
                  </Link>
                </div>
              )}
            </ArticleContent>

            <ArticleActions title={post.title} />
            {(!post.membersOnly || isLoggedIn) && <CommentSection postId={post.id} />}
          </div>
        </article>

        <div className="mt-8 text-center">
          <Link href="/news" className="inline-flex items-center gap-2 text-[#1a5632] hover:underline text-sm">
            <ChevronRight className="w-4 h-4" /> {t('allNews')}
          </Link>
        </div>
      </div>
    </div>
  );
}
