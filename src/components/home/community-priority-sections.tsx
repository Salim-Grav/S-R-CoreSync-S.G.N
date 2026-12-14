"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Pin } from "lucide-react";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { resolveImage } from "@/lib/image-fallback";
import SafeImage from "@/components/ui/safe-image";

export interface PriorityHomePost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  image: string | null;
  category: string;
  newsCategory?: string;
  isPinned?: boolean;
  sourceLabel?: string | null;
}

export function CommunityPrioritySections({
  communityPosts,
  syriaPosts = [],
  generalPosts,
}: {
  communityPosts: PriorityHomePost[];
  syriaPosts?: PriorityHomePost[];
  generalPosts: PriorityHomePost[];
}) {
  const tnc = useTranslations("newsClassification");
  const t = useTranslations("home");
  const locale = useLocale();
  const isAr = locale === "ar";

  if (communityPosts.length === 0 && syriaPosts.length === 0 && generalPosts.length === 0) {
    return null;
  }

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="mt-10 space-y-10">
      {/* Primary Section: Syrian Community News & Activities */}
      {communityPosts.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl md:text-2xl font-black text-[#1e3a5f] dark:text-white border-s-4 border-[#1e3a5f] dark:border-[#c8a84e] ps-3">
              {tnc("communitySectionTitle")}
            </h2>
            <Link
              href="/news"
              className="text-xs font-bold text-[#1a5632] dark:text-emerald-400 hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {communityPosts.slice(0, 6).map((news) => {
              const thumb = resolveImage(news.image, news.title, news.category);
              const href = news.slug ? `/news/${news.slug}` : "/news";
              return (
                <article
                  key={news.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
                >
                  <Link href={href} className="block relative aspect-video overflow-hidden">
                    <SafeImage
                      src={thumb}
                      alt=""
                      fallbackSrc={resolveImage(null, news.title, news.category)}
                      width={640}
                      height={360}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                  <div className="p-4 flex flex-col flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block bg-[#1e3a5f] text-white px-2.5 py-0.5 rounded text-[11px] font-bold">
                        {tnc("communityStatementBadge")}
                      </span>
                      {news.isPinned && (
                        <span className="inline-flex items-center gap-1 bg-[#c8a84e] text-[#0d2e1a] px-2 py-0.5 rounded text-[11px] font-black">
                          <Pin className="w-3 h-3" />
                          {tnc("pinnedBadge")}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 mb-2 text-base font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      <Link href={href} className="hover:text-[#1a5632] dark:hover:text-emerald-400 transition-colors">
                        {formatLocalizedDigits(news.title, locale)}
                      </Link>
                    </h3>

                    {news.excerpt && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed mb-3 flex-1">
                        {formatLocalizedDigits(news.excerpt.slice(0, 140), locale)}
                      </p>
                    )}

                    <Link
                      href={href}
                      className="mt-auto text-xs font-black text-[#1e3a5f] dark:text-[#c8a84e] hover:underline"
                    >
                      {tnc("viewDetailsArrow")}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Syria News Section */}
      {syriaPosts.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl md:text-2xl font-black text-[#1e3a5f] dark:text-white border-s-4 border-[#c8a84e] ps-3">
              {tnc("syriaSectionTitle")}
            </h2>
            <Link
              href="/news?newsCategory=syria"
              className="text-xs font-bold text-[#1a5632] dark:text-emerald-400 hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {syriaPosts.slice(0, 6).map((news) => {
              const thumb = resolveImage(news.image, news.title, news.category);
              const href = news.slug ? `/news/${news.slug}` : "/news";
              return (
                <article
                  key={news.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
                >
                  <Link href={href} className="block relative aspect-video overflow-hidden">
                    <SafeImage
                      src={thumb}
                      alt=""
                      fallbackSrc={resolveImage(null, news.title, news.category)}
                      width={640}
                      height={360}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                  <div className="p-4 flex flex-col flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block bg-[#c8a84e] text-[#0d2e1a] px-2.5 py-0.5 rounded text-[11px] font-bold">
                        {tnc("syriaBadge")}
                      </span>
                      {news.isPinned && (
                        <span className="inline-flex items-center gap-1 bg-[#1e3a5f] text-white px-2 py-0.5 rounded text-[11px] font-black">
                          <Pin className="w-3 h-3" />
                          {tnc("pinnedBadge")}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 mb-2 text-base font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      <Link href={href} className="hover:text-[#1a5632] dark:hover:text-emerald-400 transition-colors">
                        {formatLocalizedDigits(news.title, locale)}
                      </Link>
                    </h3>
                    {news.excerpt && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed mb-3 flex-1">
                        {formatLocalizedDigits(news.excerpt.slice(0, 140), locale)}
                      </p>
                    )}
                    <Link href={href} className="mt-auto text-xs font-black text-[#1e3a5f] dark:text-[#c8a84e] hover:underline">
                      {tnc("viewDetailsArrow")}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Secondary Section: Netherlands News & Public Affairs */}
      {generalPosts.length > 0 && (
        <section className="bg-slate-50 dark:bg-slate-900/60 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-black text-slate-700 dark:text-slate-200 border-s-4 border-slate-500 ps-3">
              {tnc("generalSectionTitle")}
            </h3>
            <Link
              href="/news"
              className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {generalPosts.slice(0, 6).map((item) => {
              const href = item.slug ? `/news/${item.slug}` : "/news";
              return (
                <article
                  key={item.id}
                  className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {tnc("netherlandsUpdatesBadge")}
                      </span>
                      {item.sourceLabel && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {item.sourceLabel}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {formatLocalizedDigits(item.title, locale)}
                    </h4>
                  </div>

                  <Link
                    href={href}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {tnc("readArticle")}
                  </Link>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
