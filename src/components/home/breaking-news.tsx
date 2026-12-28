"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { Loader2, Radio } from "lucide-react";
import { formatLocalizedDigits, localizeCategory } from "@/lib/language-guard";
import { decodeHtmlEntities } from "@/lib/decode-html-entities";

interface TickerItem {
  id: string;
  title: string;
  url: string | null;
  slug: string | null;
  category: string;
  external: boolean;
}

interface BreakingNewsProps {
  /** أخبار ظاهرة بالفعل في أقسام الرئيسية — لا نكررها في الشريط */
  excludeSlugs?: string[];
  /** عناصر ابتدائية قادمة من السيرفر لتجنب دوّارة التحميل */
  initialItems?: TickerItem[];
}

export function BreakingNews({ excludeSlugs = [], initialItems = [] }: BreakingNewsProps) {
  const t = useTranslations();
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [items, setItems] = useState<TickerItem[]>(initialItems);
  const [source, setSource] = useState<"syria_tv" | "community" | "mixed" | "fallback" | "disabled">("community");
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(initialItems.length === 0);
  const excludeKey = excludeSlugs.join(",");

  useEffect(() => {
    const params = new URLSearchParams({ locale });
    if (excludeKey) params.set("exclude", excludeKey);
    fetch(`/api/breaking-ticker?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setEnabled(data?.enabled !== false);
        setSource(data?.source || "community");
        setItems(Array.isArray(data?.items) ? data.items : []);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [locale, excludeKey]);

  if (!enabled) return null;

  if (loading) {
    return (
      <div className="bg-[#8b1e1e] text-white h-10 flex items-center justify-center">
        <Loader2 className="w-4 h-4 animate-spin text-white/80" />
      </div>
    );
  }

  if (!items.length) return null;

  const badgeLabel =
    source === "syria_tv" ? t("breaking.syriaUpdates") : t("breaking.label");

  return (
    <div className="bg-[#8b1e1e] text-white overflow-hidden border-b border-red-900 select-none w-full max-w-full" dir={isRtl ? "rtl" : "ltr"}>
      <div className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 flex items-center h-10 min-w-0 overflow-hidden">
        {/* التسمية الثابتة */}
        <div className="bg-white text-[#8b1e1e] px-2.5 sm:px-3.5 h-full flex items-center gap-1.5 sm:gap-2 font-black text-[11px] sm:text-sm z-20 shadow-md flex-shrink-0 max-w-[42%] sm:max-w-none">
          <Radio className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-pulse flex-shrink-0" />
          <span className="truncate">{badgeLabel}</span>
        </div>

        {/* الشريط المتحرك التفاعلي (يتوقف عند التمرير بالماوس) */}
        <div className="flex-1 min-w-0 overflow-hidden relative h-full flex items-center">
          <div className={`flex ${isRtl ? "flex-row-reverse" : "flex-row"} gap-8 sm:gap-12 whitespace-nowrap cursor-pointer animate-marquee-continuous`}>
            {[...items, ...items].map((item, index) => {
              const label = formatLocalizedDigits(decodeHtmlEntities(item.title), locale);
              if (item.external && item.url) {
                return (
                  <a
                    key={`${item.id}-${index}`}
                    href={item.url}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className="flex items-center gap-3 text-sm font-semibold hover:text-red-200 transition-colors text-white"
                  >
                    <span>{label}</span>
                    <span className="text-red-300 mx-2" dir="ltr">•</span>
                  </a>
                );
              }
              if (item.slug) {
                return (
                  <Link
                    key={`${item.id}-${index}`}
                    href={`/news/${item.slug}`}
                    className="flex items-center gap-3 text-sm font-semibold hover:text-red-200 transition-colors text-white"
                  >
                    {item.category && (
                      <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded font-bold">
                        {localizeCategory(item.category, locale)}
                      </span>
                    )}
                    <span>{label}</span>
                    <span className="text-red-300 mx-2" dir="ltr">•</span>
                  </Link>
                );
              }
              return (
                <span
                  key={`${item.id}-${index}`}
                  className="flex items-center gap-3 text-sm font-semibold text-white"
                >
                  <span>{label}</span>
                  <span className="text-red-300 mx-2" dir="ltr">•</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
