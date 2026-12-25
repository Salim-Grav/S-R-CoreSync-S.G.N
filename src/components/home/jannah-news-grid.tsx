"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { CalendarDays, MapPin, Pin, ArrowLeft } from "lucide-react";
import { resolveImage } from "@/lib/image-fallback";
import NewsImageFrame from "@/components/ui/news-image-frame";
import { formatDate, toStandardNumbers } from "@/lib/date";
import { decodeHtmlEntities } from "@/lib/decode-html-entities";
import SafeImage from "@/components/ui/safe-image";

export interface JannahPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  image: string | null;
  category: string;
  source?: string | null;
  sourceLabel?: string | null;
  newsCategory?: string | null;
  isPinned?: boolean;
  createdAt: string | Date;
}

type BlockVariant = "community" | "netherlands" | "syria";

/** لوحة ألوان مميزة لكل بلوك (أخضر الجالية / برتقالي هولندا / ذهبي سوريا) */
const BLOCK_STYLES: Record<
  BlockVariant,
  { accentClass: string; badgeClass: string; chipClass: string }
> = {
  community: {
    accentClass: "text-[#1a5632] dark:text-emerald-300 border-[#1a5632] dark:border-emerald-400",
    badgeClass: "bg-[#1a5632] text-white",
    chipClass: "bg-[#1a5632]/10 text-[#1a5632] dark:bg-emerald-400/10 dark:text-emerald-300",
  },
  netherlands: {
    accentClass: "text-[#c2410c] dark:text-orange-300 border-[#c2410c] dark:border-orange-400",
    badgeClass: "bg-[#c2410c] text-white",
    chipClass: "bg-[#c2410c]/10 text-[#c2410c] dark:bg-orange-400/10 dark:text-orange-300",
  },
  syria: {
    accentClass: "text-[#8a6d1f] dark:text-[#c8a84e] border-[#c8a84e]",
    badgeClass: "bg-[#c8a84e] text-[#0d2e1a]",
    chipClass: "bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#c8a84e]",
  },
};

/**
 * بلوك أخبار بنمط مجلة Jannah: بطاقة بارزة كبيرة على اليمين (صورة واضحة، شارة
 * المصدر/المدينة، التاريخ، المقتطف) + 3–4 بطاقات ثانوية مضغوطة على اليسار.
 */
function JannahNewsBlock({
  title,
  href,
  variant,
  posts,
}: {
  title: string;
  href: string;
  variant: BlockVariant;
  posts: JannahPost[];
}) {
  const t = useTranslations("home");
  const tnc = useTranslations("newsClassification");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || posts.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % posts.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [paused, posts.length]);

  if (!posts.length) return null;

  const style = BLOCK_STYLES[variant];
  const currentIdx = activeIndex % posts.length;
  const lead = posts[currentIdx];
  const secondary = posts.filter((_, i) => i !== currentIdx).slice(0, 4);
  const leadHref = lead.slug ? `/news/${lead.slug}` : "/news";
  const leadSource = lead.sourceLabel || lead.source || "";

  return (
    <section
      className="space-y-5"
      dir={isRtl ? "rtl" : "ltr"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* رأس البلوك */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={`text-xl md:text-2xl font-black border-s-4 ps-3 ${style.accentClass}`}>
          {title}
        </h2>
        <Link
          href={href}
          className="text-xs font-bold text-[#1a5632] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
        >
          <span>{t("viewAll")}</span>
          <ArrowLeft className={`w-3.5 h-3.5 ${isRtl ? "" : "rotate-180"}`} />
        </Link>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* البطاقة البارزة الكبيرة — يمين في RTL */}
        <article className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#1a5632]/15 dark:border-[#c8a84e]/25 hover:border-[#c8a84e]/60 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
          <Link href={leadHref} className="block relative aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-slate-800">
            <NewsImageFrame
              src={resolveImage(lead.image, lead.title, lead.category, "hero")}
              fallbackSrc={resolveImage(null, lead.title, lead.category)}
              alt={lead.title}
              width={960}
              height={540}
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="absolute inset-0 w-full h-full"
              imageClassName="group-hover:scale-105 transition-transform duration-700"
              loading="eager"
              fetchPriority="high"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            <span
              className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black shadow-sm ${style.badgeClass}`}
            >
              {lead.isPinned && <Pin className="w-3 h-3" />}
              {title}
            </span>
          </Link>

          <div className="p-5">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              {leadSource && (
                <span
                  className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-md ${style.chipClass}`}
                >
                  <MapPin className="w-3 h-3" />
                  {toStandardNumbers(leadSource)}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="w-3 h-3" />
                {toStandardNumbers(formatDate(lead.createdAt, locale))}
              </span>
            </div>

            <h3 className="mt-2 text-lg md:text-xl font-black text-slate-900 dark:text-white line-clamp-2 leading-snug">
              <Link
                href={leadHref}
                className="hover:text-[#1a5632] dark:hover:text-emerald-400 transition-colors"
              >
                {toStandardNumbers(decodeHtmlEntities(lead.title))}
              </Link>
            </h3>

            {lead.excerpt && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                {toStandardNumbers(decodeHtmlEntities(lead.excerpt.slice(0, 220)))}
              </p>
            )}

            <Link
              href={leadHref}
              className="mt-3 inline-block text-xs font-black text-[#1a5632] dark:text-[#c8a84e] hover:underline"
            >
              {tnc("readFullDetails")}
            </Link>
          </div>
        </article>

        {/* البطاقات الثانوية المضغوطة — يسار في RTL */}
        <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {secondary.map((item) => {
            const href2 = item.slug ? `/news/${item.slug}` : "/news";
            const itemSource = item.sourceLabel || item.source || "";
            return (
              <article
                key={item.id}
                className="flex gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow"
              >
                <Link
                  href={href2}
                  className="relative w-28 sm:w-32 lg:w-32 xl:w-36 aspect-[4/3] shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800"
                >
                  <NewsImageFrame
                    src={resolveImage(item.image, item.title, item.category, "small")}
                    fallbackSrc={resolveImage(null, item.title, item.category)}
                    alt={item.title}
                    width={240}
                    height={240}
                    className="absolute inset-0 w-full h-full"
                  />
                </Link>
                <div className="min-w-0 flex flex-col">
                  <span
                    className={`inline-flex self-start px-2 py-0.5 rounded text-[10px] font-black ${style.badgeClass}`}
                  >
                    {title}
                  </span>
                  <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    <Link
                      href={href2}
                      className="hover:text-[#1a5632] dark:hover:text-emerald-400 transition-colors"
                    >
                      {toStandardNumbers(item.title)}
                    </Link>
                  </h4>
                  <div className="mt-auto pt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                    {itemSource && (
                      <span className="inline-flex items-center gap-0.5 font-bold">
                        <MapPin className="w-2.5 h-2.5" />
                        {toStandardNumbers(itemSource)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5">
                      <CalendarDays className="w-2.5 h-2.5" />
                      {toStandardNumbers(formatDate(item.createdAt, locale))}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * شبكة الأخبار الثلاثة: أخبار الجالية، أخبار هولندا، أخبار سوريا.
 * تستبعد أي مقال مكرر (بنفس المعرّف) بين البلوكات الثلاثة قبل العرض — صفر تكرار.
 */
export function JannahNewsGrid({
  communityPosts,
  netherlandsPosts,
  syriaPosts,
}: {
  communityPosts: JannahPost[];
  netherlandsPosts: JannahPost[];
  syriaPosts: JannahPost[];
}) {
  const t = useTranslations("home");

  const seen = new Set<string>();
  const take = (list: JannahPost[]): JannahPost[] => {
    const out: JannahPost[] = [];
    for (const post of list) {
      if (seen.has(post.id)) continue;
      seen.add(post.id);
      out.push(post);
    }
    return out;
  };

  const community = take(communityPosts);
  const netherlands = take(netherlandsPosts);
  const syria = take(syriaPosts);

  if (!community.length && !netherlands.length && !syria.length) return null;

  return (
    <div className="space-y-12">
      <JannahNewsBlock
        title={t("jannah.community")}
        href="/news?newsCategory=community"
        variant="community"
        posts={community}
      />
      <JannahNewsBlock
        title={t("jannah.netherlands")}
        href="/news?newsCategory=partner_general"
        variant="netherlands"
        posts={netherlands}
      />
      <JannahNewsBlock
        title={t("jannah.syria")}
        href="/news?newsCategory=syria"
        variant="syria"
        posts={syria}
      />
    </div>
  );
}
