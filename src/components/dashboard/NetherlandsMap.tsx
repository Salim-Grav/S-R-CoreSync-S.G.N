"use client";

import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin, Users } from "lucide-react";
import { DUTCH_PROVINCES, normalizeDutchProvince } from "@/lib/nl-provinces";
import { formatLocalizedNumber } from "@/lib/language-guard";
import {
  NL_MAP_CITY_PINS,
  NL_MAP_VIEWBOX,
  NL_PROVINCE_GEOMETRIES,
} from "@/lib/nl-map-geometry";

interface ProvinceData {
  name: string;
  count: number;
  isoCode?: string;
}

interface NetherlandsMapProps {
  data: ProvinceData[];
  mapClassName?: string;
  selectedProvince?: string | null;
  onSelectProvince?: (id: string) => void;
}

type DensityTier = 0 | 1 | 2 | 3;

function getDensityTier(count: number, maxCount: number): DensityTier {
  if (count <= 0 || maxCount <= 0) return 0;
  const ratio = count / maxCount;
  if (ratio <= 0.33) return 1;
  if (ratio <= 0.66) return 2;
  return 3;
}

function getTierFillClass(tier: DensityTier, isSelected: boolean, isHovered: boolean): string {
  if (isSelected) {
    return "fill-emerald-700 dark:fill-emerald-600 stroke-amber-400 dark:stroke-amber-300";
  }
  if (isHovered) {
    return tier === 0
      ? "fill-amber-100/90 dark:fill-amber-900/50 stroke-emerald-700 dark:stroke-amber-400"
      : "fill-emerald-500 dark:fill-emerald-500 stroke-amber-400 dark:stroke-amber-300";
  }
  switch (tier) {
    case 0:
      return "fill-slate-100 dark:fill-slate-800/85 stroke-slate-500/80 dark:stroke-slate-600";
    case 1:
      return "fill-emerald-200/90 dark:fill-emerald-900/65 stroke-emerald-700/75 dark:stroke-emerald-500/70";
    case 2:
      return "fill-emerald-400/85 dark:fill-emerald-700/80 stroke-emerald-800/85 dark:stroke-emerald-400/80";
    case 3:
      return "fill-emerald-600 dark:fill-emerald-600 stroke-emerald-950/80 dark:stroke-emerald-300";
  }
}

export function NetherlandsMap({
  data,
  mapClassName = "",
  selectedProvince,
  onSelectProvince,
}: NetherlandsMapProps) {
  const locale = useLocale();
  const t = useTranslations("provinceMap");
  const isArabic = locale === "ar";
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showCities, setShowCities] = useState<boolean>(true);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const countMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of DUTCH_PROVINCES) {
      map[p.id] = 0;
    }
    for (const item of data) {
      const canonical = normalizeDutchProvince(item.name)?.id;
      if (canonical) {
        map[canonical] = (map[canonical] || 0) + item.count;
      }
    }
    return map;
  }, [data]);

  const { maxCount, totalCount } = useMemo(() => {
    let max = 0;
    let total = 0;
    for (const p of DUTCH_PROVINCES) {
      const c = countMap[p.id] || 0;
      total += c;
      if (c > max) max = c;
    }
    return { maxCount: max, totalCount: total };
  }, [countMap]);

  const normalizedSelected = selectedProvince
    ? (normalizeDutchProvince(selectedProvince)?.id ?? null)
    : null;

  const metaById = useMemo(() => {
    const map: Record<string, (typeof DUTCH_PROVINCES)[number]> = {};
    for (const p of DUTCH_PROVINCES) {
      map[p.id] = p;
    }
    return map;
  }, []);

  const geometryById = useMemo(() => {
    const map: Record<string, (typeof NL_PROVINCE_GEOMETRIES)[number]> = {};
    for (const g of NL_PROVINCE_GEOMETRIES) {
      map[g.id] = g;
    }
    return map;
  }, []);

  const hoveredMeta = hoveredId ? metaById[hoveredId] ?? null : null;
  const hoveredCount = hoveredId ? countMap[hoveredId] || 0 : 0;
  const hoveredShare =
    totalCount > 0 ? Math.round((hoveredCount / totalCount) * 100) : 0;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  return (
    <div
      className={`relative w-full h-full min-h-[420px] flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-50 via-white to-slate-100/90 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 p-3 sm:p-4 select-none ${mapClassName}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoveredId(null)}
    >
      {/* Top toolbar inside canvas */}
      <div className="relative z-10 flex items-center justify-between gap-2 mb-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-xs backdrop-blur-sm">
          <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{formatLocalizedNumber(totalCount, locale)}</span>
          <span className="text-slate-400">•</span>
          <span>{t("memberUnit")}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowCities((prev) => !prev)}
          aria-pressed={showCities}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer backdrop-blur-sm ${
            showCities
              ? "bg-emerald-50/90 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
              : "bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <MapPin className="w-3 h-3 shrink-0" />
          <span>{t("citiesToggleLabel")}</span>
        </button>
      </div>

      {/* Real Cartographic 12-Province SVG */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center">
        <svg
          viewBox={NL_MAP_VIEWBOX}
          className="w-full h-full max-h-[450px] drop-shadow-sm"
          role="img"
          aria-label={t("headerTitle")}
        >
          <defs>
            <pattern
              id="nl-carto-grid"
              width="32"
              height="32"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.6"
                className="text-slate-200/75 dark:text-slate-800/70"
              />
            </pattern>
            <filter id="nl-prov-lift" x="-8%" y="-8%" width="116%" height="116%">
              <feDropShadow
                dx="0"
                dy="4"
                stdDeviation="5"
                floodColor="#0f172a"
                floodOpacity="0.22"
              />
            </filter>
          </defs>

          {/* Carto light map subtle grid backdrop */}
          <rect
            x="0"
            y="0"
            width="600"
            height="680"
            rx="16"
            fill="url(#nl-carto-grid)"
          />

          {/* Province polygons (rendered in two passes so hovered/selected draws on top cleanly) */}
          <g>
            {NL_PROVINCE_GEOMETRIES.map((geom) => {
              const meta = metaById[geom.id];
              if (!meta) return null;
              const isSelected = normalizedSelected === geom.id;
              const isHovered = hoveredId === geom.id;
              if (isSelected || isHovered) return null;

              const count = countMap[geom.id] || 0;
              const tier = getDensityTier(count, maxCount);
              const fillClass = getTierFillClass(tier, false, false);

              return (
                <path
                  key={geom.id}
                  id={geom.isoCode}
                  data-province={geom.id}
                  d={geom.path}
                  fillRule="evenodd"
                  strokeLinejoin="round"
                  strokeWidth={1.1}
                  className={`cursor-pointer transition-colors duration-200 ${fillClass}`}
                  onMouseEnter={() => setHoveredId(geom.id)}
                  onClick={() => onSelectProvince?.(geom.id)}
                />
              );
            })}

            {/* Active / Hovered province pass for crisp overlapping border & subtle lift */}
            {NL_PROVINCE_GEOMETRIES.map((geom) => {
              const meta = metaById[geom.id];
              if (!meta) return null;
              const isSelected = normalizedSelected === geom.id;
              const isHovered = hoveredId === geom.id;
              if (!isSelected && !isHovered) return null;

              const count = countMap[geom.id] || 0;
              const tier = getDensityTier(count, maxCount);
              const fillClass = getTierFillClass(tier, isSelected, isHovered);

              return (
                <path
                  key={`${geom.id}-active`}
                  id={geom.isoCode}
                  data-province={geom.id}
                  d={geom.path}
                  fillRule="evenodd"
                  strokeLinejoin="round"
                  strokeWidth={isSelected ? 2.4 : 1.9}
                  filter="url(#nl-prov-lift)"
                  style={{ transform: "translateY(-2px)" }}
                  className={`cursor-pointer transition-all duration-200 ${fillClass}`}
                  onMouseEnter={() => setHoveredId(geom.id)}
                  onClick={() => onSelectProvince?.(geom.id)}
                />
              );
            })}
          </g>

          {/* Major city pins */}
          {showCities && (
            <g className="pointer-events-none">
              {NL_MAP_CITY_PINS.map((city) => {
                const cityFocused =
                  hoveredId === city.provinceId ||
                  normalizedSelected === city.provinceId;
                const cityName =
                  locale === "ar"
                    ? city.ar
                    : locale === "nl"
                      ? city.nl
                      : city.en;
                return (
                  <g key={city.id} opacity={cityFocused ? 1 : 0.65}>
                    <circle
                      cx={city.x}
                      cy={city.y}
                      r={cityFocused ? 3.5 : 2.3}
                      className={
                        cityFocused
                          ? "fill-amber-400 stroke-slate-900"
                          : "fill-slate-600 dark:fill-slate-300 stroke-white dark:stroke-slate-900"
                      }
                      strokeWidth={1.1}
                    />
                    {cityFocused && (
                      <text
                        x={city.x}
                        y={city.y - 6}
                        textAnchor="middle"
                        className="fill-slate-900 dark:fill-white stroke-white/90 dark:stroke-slate-950/90 font-semibold"
                        style={{
                          fontSize: isArabic ? "9.5px" : "8.5px",
                          paintOrder: "stroke",
                          strokeWidth: "2.5px",
                          strokeLinejoin: "round",
                        }}
                      >
                        {cityName}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Province Labels + Member Count Pills */}
          <g className="pointer-events-none">
            {DUTCH_PROVINCES.map((prov) => {
              const geom = geometryById[prov.id];
              if (!geom) return null;
              const isSelected = normalizedSelected === prov.id;
              const isHovered = hoveredId === prov.id;
              const count = countMap[prov.id] || 0;
              const tier = getDensityTier(count, maxCount);
              const label =
                locale === "ar"
                  ? prov.ar
                  : locale === "nl"
                    ? prov.nl
                    : prov.en;

              const onDarkFill = isSelected || tier === 3 || (isHovered && tier > 0);
              const textFillClass = onDarkFill
                ? "fill-white"
                : "fill-slate-800 dark:fill-slate-100";

              return (
                <g
                  key={`label-${prov.id}`}
                  style={
                    isSelected || isHovered
                      ? { transform: "translateY(-2px)" }
                      : undefined
                  }
                >
                  <text
                    x={geom.labelX}
                    y={geom.labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={`font-bold ${textFillClass} ${
                      onDarkFill
                        ? "stroke-emerald-950/80"
                        : "stroke-white/85 dark:stroke-slate-950/85"
                    }`}
                    style={{
                      fontSize: isArabic ? "11.5px" : "10px",
                      paintOrder: "stroke",
                      strokeWidth: onDarkFill ? "2.4px" : "2.6px",
                      strokeLinejoin: "round",
                    }}
                  >
                    {label}
                  </text>
                  {count > 0 && (
                    <g transform={`translate(${geom.labelX}, ${geom.labelY + 14})`}>
                      <rect
                        x="-14"
                        y="-7.5"
                        width="28"
                        height="15"
                        rx="7.5"
                        className={
                          isSelected
                            ? "fill-amber-400 stroke-emerald-950"
                            : "fill-white/95 dark:fill-slate-900/95 stroke-emerald-700/70 dark:stroke-emerald-400/70"
                        }
                        strokeWidth={1}
                      />
                      <text
                        x="0"
                        y="0.5"
                        textAnchor="middle"
                        dominantBaseline="central"
                        className={
                          isSelected
                            ? "fill-slate-950 font-extrabold"
                            : "fill-emerald-800 dark:fill-emerald-300 font-bold"
                        }
                        style={{ fontSize: "9px" }}
                      >
                        {formatLocalizedNumber(count, locale)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating Glass Tooltip on Hover */}
        {hoveredMeta && tooltipPos && (
          <div
            className="pointer-events-none absolute z-20 rounded-xl bg-slate-950/92 dark:bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 shadow-xl border border-white/15 text-xs transition-opacity duration-150 min-w-[165px]"
            style={{
              left: `${Math.min(Math.max(tooltipPos.x + 14, 10), 260)}px`,
              top: `${Math.max(tooltipPos.y - 72, 10)}px`,
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-bold text-white">
                {locale === "ar"
                  ? hoveredMeta.ar
                  : locale === "nl"
                    ? hoveredMeta.nl
                    : hoveredMeta.en}
              </span>
              <span className="text-[10px] font-mono text-amber-300 bg-white/10 px-1.5 py-0.5 rounded">
                {hoveredMeta.isoCode}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 text-[11px] text-slate-200">
              <span>
                <strong className="text-emerald-400">
                  {formatLocalizedNumber(hoveredCount, locale)}
                </strong>{" "}
                {t("memberUnit")}
              </span>
              {totalCount > 0 && (
                <span className="text-slate-400">
                  {formatLocalizedNumber(hoveredShare, locale)}%
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Density Heatmap Legend Bar */}
      <div className="relative z-10 mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          {t("legendTitle")}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 border border-slate-400 dark:border-slate-600" />
            <span>{t("noMembersLabel")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-200 dark:bg-emerald-900 border border-emerald-600/60" />
            <span>{t("lowDensityLabel")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-400 dark:bg-emerald-700 border border-emerald-700/70" />
            <span>{t("mediumDensityLabel")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-600 border border-emerald-800" />
            <span>{t("highDensityLabel")}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default NetherlandsMap;
