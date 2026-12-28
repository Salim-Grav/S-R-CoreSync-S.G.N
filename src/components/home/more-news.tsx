"use client";

import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { Clock } from "lucide-react";
import { resolveImage } from "@/lib/image-fallback";
import NewsImageFrame from "@/components/ui/news-image-frame";
import SafeImage from "@/components/ui/safe-image";
import { Play } from "lucide-react";
import { formatLocalizedDigits } from "@/lib/language-guard";

interface Post { title: string; img: string | null; time: string; slug: string; videoId?: string; cat?: string; }

export function MoreNews({ posts }: { posts: Post[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const isRtl = locale === "ar";
  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="mt-10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-gray-900">{t("home.moreNews")}</h3>
        <Link href="/news" className="text-sm text-[#1a5632] hover:underline">{t("home.viewAll")}</Link>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {posts.slice(0, 4).map(item => {
          const isVideo = !!(item.videoId);
          const thumb = resolveImage(item.img || (item.videoId ? `https://img.youtube.com/vi/${item.videoId}/hqdefault.jpg` : null), item.title, item.cat, "card");

          return (
            <Link key={item.slug || item.title} href={item.slug ? `/news/${item.slug}` : "/news"} className="bg-white rounded-xl overflow-hidden border hover:shadow-md transition-shadow group">
              <div className="relative overflow-hidden">
                <NewsImageFrame src={thumb} fallbackSrc={resolveImage(null, item.title, item.cat)} alt="" width={640} height={360} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 300px" className="aspect-video w-full" imageClassName="group-hover:scale-105 transition-transform duration-500" />
                {isVideo && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <span className="w-9 h-9 rounded-full bg-red-600 flex items-center justify-center shadow">
                      <Play className={`w-4 h-4 text-white ${isRtl ? "mr-0.5" : "ml-0.5"}`} fill="currentColor" />
                    </span>
                  </span>
                )}
              </div>
              <div className="p-3">
                <p className="text-sm font-bold text-gray-900 line-clamp-2 leading-snug">{formatLocalizedDigits(item.title, locale)}</p>
                <div className="flex items-center gap-1 mt-2 text-xs text-gray-400">
                  <Clock className="w-3 h-3" />
                  <span>{formatLocalizedDigits(item.time, locale)}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

