"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { LayoutTemplate, Users2, FileCheck2, ArrowLeft, ArrowRight } from "lucide-react";

export function TemplatesShowcase() {
  const t = useTranslations("templatesShowcase");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const items = [
    {
      tag: t("item1Tag"),
      title: t("item1Title"),
      desc: t("item1Desc"),
      href: "/about",
      icon: LayoutTemplate,
    },
    {
      tag: t("item2Tag"),
      title: t("item2Title"),
      desc: t("item2Desc"),
      href: "/join",
      icon: Users2,
    },
    {
      tag: t("item3Tag"),
      title: t("item3Title"),
      desc: t("item3Desc"),
      href: "/regulations",
      icon: FileCheck2,
    },
  ];

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-10"
    >
      <div className="mb-7 max-w-2xl">
        <span className="inline-flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#f3e4b2] border border-[#c8a84e]/35 mb-3">
          {t("badge")}
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-[#1a5632] dark:text-white tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          {t("subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {items.map((item, idx) => {
          const Icon = item.icon;
          const barWidth = idx === 0 ? "w-2/5 bg-[#c8a84e]" : idx === 1 ? "w-1/3 bg-[#1a5632] dark:bg-emerald-500" : "w-3/5 bg-[#c8a84e]";
          const lineWidths = idx === 0 ? ["w-full", "w-3/4", "w-1/2"] : idx === 1 ? ["w-5/6", "w-3/5", "w-1/2"] : ["w-11/12", "w-4/5", "w-1/2"];
          return (
            <Link
              key={item.tag}
              href={item.href}
              onMouseMove={handleMouseMove}
              className="group relative overflow-hidden rounded-3xl border border-[#1a5632]/15 dark:border-[#c8a84e]/25 bg-white dark:bg-slate-900/60 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-[#c8a84e]/60 transition-all duration-300"
            >
              {/* Spotlight mouse hover glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background:
                    "radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgba(200, 168, 78, 0.16), transparent 70%)",
                }}
              />

              {/* شريط المعاينة الشبكية أعلى كل بطاقة */}
              <div
                aria-hidden="true"
                className="relative z-10 h-32 p-4 flex flex-col justify-between border-b border-[#1a5632]/10 dark:border-[#c8a84e]/15 bg-gradient-to-br from-[#1a5632]/10 via-[#0d2e1a]/5 to-[#c8a84e]/10 dark:from-[#0f291a] dark:via-[#0b1f14] dark:to-[#241f0d]"
              >
                <div className={`h-2 rounded-full opacity-80 ${barWidth}`} />
                <div className="space-y-2">
                  <span className={`block h-2.5 rounded-md bg-[#1a5632]/15 dark:bg-white/15 ${lineWidths[0]}`} />
                  <span className={`block h-2.5 rounded-md bg-[#1a5632]/15 dark:bg-white/15 ${lineWidths[1]}`} />
                  <span className={`block h-2.5 rounded-md bg-[#1a5632]/20 dark:bg-emerald-500/20 border border-[#1a5632]/40 dark:border-emerald-400/50 ${lineWidths[2]}`} />
                </div>
              </div>

              <div className="relative z-10 p-6">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#f3e4b2]">
                    {item.tag}
                  </span>
                  <span className="w-10 h-10 rounded-xl bg-[#1a5632]/10 dark:bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#c8a84e] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                </div>

                <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                  {item.desc}
                </p>

                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1a5632] dark:text-[#c8a84e]">
                  <span>{t("open")}</span>
                  {isRtl ? (
                    <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  )}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
