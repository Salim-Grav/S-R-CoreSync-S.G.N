"use client";

import { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { Facebook, Instagram, Youtube, Twitter, Siren } from "lucide-react";
import { TikTok } from "@/components/tiktok-icon";
import { useFeatureFlags } from "@/lib/use-feature-flags";
import LanguageSwitcher from "@/components/language-switcher";

const socials = [
  { icon: Facebook, href: "https://www.facebook.com/DeSyrischeGemeenschapInNederland", name: "Facebook" },
  { icon: Instagram, href: "https://www.instagram.com/sgn_syria/", name: "Instagram" },
  { icon: Youtube, href: "https://www.youtube.com/@SY-NL", name: "YouTube" },
  { icon: Twitter, href: "https://x.com/SGN2098551", name: "Twitter" },
  { icon: TikTok, href: "https://www.tiktok.com/@sgn_syria", name: "TikTok" },
];

export function TopBar() {
  const t = useTranslations();
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { isVisible } = useFeatureFlags();
  const [liveDate, setLiveDate] = useState("");

  useEffect(() => {
    const intlLocale = locale === "ar" ? "ar-SY-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-GB";
    const formatted = new Intl.DateTimeFormat(intlLocale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
    setLiveDate(formatted);
  }, [locale]);

  return (
    <div className="relative z-[60] bg-[#1a1a2e] text-white text-xs block" dir={isRtl ? "rtl" : "ltr"}>
      <div className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-2 sm:py-0 min-h-9 flex flex-col flex-wrap gap-2 sm:flex-row sm:items-center sm:justify-between">
        {/* البداية (يمين في العربية): التاريخ الحي */}
        <div className="flex items-center gap-3 shrink-0 min-h-[1rem]">
          <span className="whitespace-nowrap" suppressHydrationWarning>
            {liveDate}
          </span>
        </div>

        {/* الوسط: روابط الخدمة المجانية المستقلة */}
        <div className="flex items-center gap-3 sm:gap-4 order-3 sm:order-2">
          <Link
            href="/prayers"
            className="hover:text-[#c8a84e] transition-colors whitespace-nowrap font-medium"
          >
            {t("nav.prayers")}
          </Link>
          {isVisible("emergency") && (
            <Link
              href="/emergency"
              className="bg-red-600/90 hover:bg-red-600 text-white font-bold px-2.5 py-0.5 rounded-full transition-colors text-[11px] flex items-center gap-1 shadow-sm whitespace-nowrap"
            >
              <Siren className="w-3 h-3 shrink-0" />
              <span>{t("nav.emergency")}</span>
            </Link>
          )}
        </div>

        {/* النهاية (يسار في العربية): أيقونات التواصل + مبدّل اللغة */}
        <div className="flex items-center gap-3 order-2 sm:order-3 shrink-0">
          <div className="flex items-center gap-2">
            {socials.map(s => (
              <a
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                title={s.name}
                aria-label={s.name}
                className="hover:text-[#c8a84e] transition-colors"
              >
                <s.icon className="w-3.5 h-3.5" />
              </a>
            ))}
          </div>
          <span className="text-white/20">|</span>
          {/* التنسيق يقتصر على زر المبدّل فقط (div>button) حتى لا يبيّض نص قائمة اللغات المنسدلة */}
          <div className="[&>div>button]:border-white/20 [&>div>button]:text-white [&>div>button:hover]:bg-white/10 [&>div>button:hover]:text-white">
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </div>
  );
}
