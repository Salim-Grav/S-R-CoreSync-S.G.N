"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import NetherlandsMap from "@/components/dashboard/NetherlandsMap";
import { MapPin, RotateCcw, Users, ArrowRight, ArrowLeft } from "lucide-react";
import { formatLocalizedNumber } from "@/lib/language-guard";
import { toStandardNumbers } from "@/lib/date";
import { DUTCH_PROVINCES, normalizeDutchProvince } from "@/lib/nl-provinces";

interface ProvinceData {
  name: string;
  isoCode?: string;
  count: number;
}

interface StatsResponse {
  total: number;
  provinceData: ProvinceData[];
  byCode?: Record<string, number>;
  byName?: Record<string, number>;
}

const FALLBACK_DATA: StatsResponse = {
  total: 0,
  provinceData: [],
};

export function HomeProvinceMap() {
  const locale = useLocale() as "ar" | "en" | "nl";
  const isRtl = locale === "ar";
  const tpm = useTranslations("provinceMap");
  const [stats, setStats] = useState<StatsResponse>(FALLBACK_DATA);
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/public/province-stats?t=" + Date.now())
      .then((r) => r.json())
      .then((d: StatsResponse) => {
        if (d && typeof d.total === "number" && Array.isArray(d.provinceData)) {
          setStats(d);
        }
      })
      .catch(() => {});
  }, []);

  const selectedMeta = selectedProvince ? normalizeDutchProvince(selectedProvince) : null;
  const selectedCount = selectedMeta
    ? (stats.byName?.[selectedMeta.id] ??
        stats.provinceData.find((p) => p.name === selectedMeta.id)?.count ??
        0)
    : stats.total;

  const joinHref = selectedMeta ? `/join?province=${selectedMeta.isoCode}` : "/join";

  return (
    <section
      className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 pb-16 mt-2"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div className="rounded-3xl bg-gradient-to-br from-slate-50 to-slate-100/80 dark:from-slate-900 dark:to-slate-950 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-sm">
        {/* Section Header (replaces top banner from artwork) */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold px-4 py-1.5 rounded-full border border-emerald-200/60 dark:border-emerald-900/30 mb-3">
            <MapPin className="w-3.5 h-3.5" />
            <span>{tpm("liveDbStatsBadge")}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {tpm("headerTitle")}
          </h2>
          <p className="mt-2 text-slate-500 dark:text-slate-400 text-sm max-w-2xl mx-auto">
            {tpm("headerSubtitle")}
          </p>
        </div>

        {/* Two-column Modern Layout: Pastel Interactive SVG Map + Glass Info Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Custom Pastel Interactive SVG Map */}
          <div className="lg:col-span-7 h-[490px] sm:h-[550px]">
            <NetherlandsMap
              data={stats.provinceData}
              mapClassName="h-full"
              selectedProvince={selectedProvince}
              onSelectProvince={(id) =>
                setSelectedProvince((prev) => (prev === id ? null : id))
              }
            />
          </div>

          {/* Interactive Info Panel */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur rounded-2xl p-6 shadow-md border border-slate-200/80 dark:border-slate-800 space-y-5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-full text-xs font-bold border border-blue-200/50 dark:border-blue-800/40">
                  {selectedMeta && (
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-slate-700/30"
                      style={{ backgroundColor: selectedMeta.color }}
                    />
                  )}
                  <span>
                    {selectedMeta
                      ? tpm("approvedProvinceBadge", { code: selectedMeta.isoCode })
                      : tpm("geographicBadge")}
                  </span>
                </span>

                {selectedMeta && (
                  <button
                    type="button"
                    onClick={() => setSelectedProvince(null)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#1a5632] dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tpm("resetSelection")}</span>
                  </button>
                )}
              </div>

              <div>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white leading-snug">
                  {selectedMeta ? selectedMeta[locale] : tpm("allProvincesTitle")}
                </h3>
                <p className="text-xs font-medium text-slate-400 mt-1" dir="ltr">
                  {selectedMeta ? `${selectedMeta.nl} (${selectedMeta.isoCode})` : tpm("allProvincesSub")}
                </p>
              </div>

              {/* Live DB Member Counter Box */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 flex items-center justify-between border border-slate-200/80 dark:border-slate-700">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
                  <Users className="w-4 h-4 text-[#0f766e] dark:text-emerald-400" />
                  <span>{tpm("registeredMembersLabel")}</span>
                </span>
                <span
                  className="text-3xl font-black text-[#0f766e] dark:text-emerald-400"
                  style={{ fontFamily: locale === "ar" ? undefined : "system-ui, -apple-system, sans-serif" }}
                >
                  {toStandardNumbers(formatLocalizedNumber(selectedCount, locale))}
                </span>
              </div>

              {/* Main Cities */}
              <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl p-3.5 border border-emerald-200/40 dark:border-emerald-900/30">
                <span className="font-black text-slate-800 dark:text-white block mb-1">
                  {tpm("mainCitiesLabel")}
                </span>
                <span>
                  {selectedMeta ? selectedMeta.cities[locale] : tpm("allCitiesSummary")}
                </span>
              </div>

              {/* Join CTA Button with ?province=NL-XX Auto-Prefill */}
              <Link
                href={joinHref}
                className="flex items-center justify-center gap-2 w-full bg-[#1a5632] hover:bg-[#0f3d23] text-white font-bold py-3 px-4 rounded-xl transition-colors shadow-sm text-sm"
              >
                <span>
                  {selectedMeta
                    ? tpm("joinProvinceCta", { province: selectedMeta[locale] })
                    : tpm("joinDefaultCta")}
                </span>
                {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </Link>
            </div>

            {/* Compact Pastel Province Quick Picker */}
            <div className="bg-white/90 dark:bg-slate-900/90 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex flex-wrap gap-1.5 justify-center">
                {DUTCH_PROVINCES.map((p) => {
                  const isActive = selectedMeta?.id === p.id;
                  const countVal = stats.byName?.[p.id] ?? 0;
                  return (
                    <button
                      key={p.isoCode}
                      type="button"
                      onClick={() =>
                        setSelectedProvince((prev) => (prev === p.id ? null : p.id))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        isActive
                          ? "border-slate-900 dark:border-white bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-400"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-slate-800/30 shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p[locale]}</span>
                      {countVal > 0 && (
                        <span className="opacity-75">({toStandardNumbers(formatLocalizedNumber(countVal, locale))})</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
