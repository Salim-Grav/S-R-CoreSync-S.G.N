"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Images, Play, ArrowLeft } from "lucide-react";
import { toStandardNumbers } from "@/lib/date";
import { resolveImage } from "@/lib/image-fallback";
import SafeImage from "@/components/ui/safe-image";

interface GalleryItem {
  url: string;
  title?: string;
  slug?: string;
  category?: string;
}

interface VideoItem {
  title: string;
  img: string | null;
  slug: string;
  videoId?: string;
  time: string;
  cat: string;
}

/**
 * كتلة داكنة للمركز الإعلامي: معرض صور الجالية + أحدث الفيديوهات.
 */
export function MediaCenter({ videos = [] }: { videos?: VideoItem[] }) {
  const t = useTranslations("home");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [gallery, setGallery] = useState<GalleryItem[]>([]);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await fetch(`/api/uploads?locale=${locale}&scope=community`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const list: GalleryItem[] = Array.isArray(data) ? data : [];
        if (active) setGallery(list.slice(0, 8));
      } catch {
        // تجاهل — الكتلة تُعرض بما هو متاح
      }
    })();

    return () => {
      active = false;
    };
  }, [locale]);

  const hasGallery = gallery.length > 0;
  const hasVideos = videos.length > 0;
  if (!hasGallery && !hasVideos) return null;

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      className="bg-[#0b132b] text-white py-12 sm:py-16 border-y border-white/5"
    >
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 pb-5 border-b border-white/10">
          <h2 className="text-xl md:text-2xl font-black flex items-center gap-2.5">
            <Images className="w-6 h-6 text-[#c8a84e]" />
            <span>{t("mediaCenter.title")}</span>
          </h2>
          <div className="flex items-center gap-4">
            <Link href="/gallery" className="text-xs font-bold text-[#c8a84e] hover:underline inline-flex items-center gap-1">
              <span>{t("mediaCenter.gallery")}</span>
              {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5 rotate-180" />}
            </Link>
            <Link href="/live-streams" className="text-xs font-bold text-white/70 hover:text-white inline-flex items-center gap-1">
              <span>{t("mediaCenter.live")}</span>
              {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5 rotate-180" />}
            </Link>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* معرض الصور */}
          {hasGallery && (
            <div>
              <h3 className="text-sm font-bold text-white/70 mb-4">{t("mediaCenter.galleryTitle")}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {gallery.map((item, index) => (
                  <Link
                    key={`${item.url}-${index}`}
                    href={item.slug ? `/news/${item.slug}` : "/gallery"}
                    className={`group relative overflow-hidden rounded-xl bg-white/5 border border-white/10 ${
                      index === 0 ? "col-span-2 row-span-2" : ""
                    }`}
                  >
                    <SafeImage
                      src={resolveImage(item.url, item.title || "", item.category || "")}
                      alt=""
                      fallbackSrc={resolveImage(null, item.title || "", item.category || "")}
                      width={index === 0 ? 640 : 320}
                      height={index === 0 ? 640 : 320}
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className={`w-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                        index === 0 ? "h-52 sm:h-full" : "h-24 sm:h-28"
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    {item.title && (
                      <p className="absolute bottom-2 right-2 left-2 text-[11px] font-bold text-white line-clamp-1 opacity-0 group-hover:opacity-100 transition-opacity text-right">
                        {toStandardNumbers(item.title)}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* الفيديوهات */}
          {hasVideos && (
            <div>
              <h3 className="text-sm font-bold text-white/70 mb-4">{t("mediaCenter.videoTitle")}</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {videos.slice(0, 4).map((video) => (
                  <Link
                    key={video.slug}
                    href={video.slug ? `/news/${video.slug}` : "/live-streams"}
                    className="group relative overflow-hidden rounded-xl bg-white/5 border border-white/10"
                  >
                    <div className="relative aspect-video">
                      <SafeImage
                        src={resolveImage(video.img, video.title, video.cat)}
                        alt=""
                        fallbackSrc={resolveImage(null, video.title, video.cat)}
                        width={480}
                        height={270}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-red-600/90 flex items-center justify-center shadow-xl">
                          <Play className="w-4.5 h-4.5 text-white ml-0.5" fill="currentColor" />
                        </span>
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-bold text-white line-clamp-2 leading-snug">
                        {toStandardNumbers(video.title)}
                      </p>
                      <p className="mt-1 text-[10px] text-white/50">{toStandardNumbers(video.time)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
