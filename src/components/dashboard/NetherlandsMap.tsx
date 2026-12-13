"use client";

import { useState, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedNumber } from "@/lib/language-guard";
import { DUTCH_PROVINCES, type DutchProvinceMeta } from "@/lib/nl-provinces";

interface NetherlandsMapProps {
  data: { name: string; count: number; isoCode?: string }[];
  /** Extra tailwind classes applied to the outer SVG wrapper div */
  mapClassName?: string;
  selectedProvince?: string | null;
  onSelectProvince?: (id: string) => void;
}

interface ProvinceVector {
  id: string;
  path: string;
  islands?: string[];
  x: number;
  y: number;
}

const PROVINCE_VECTORS: readonly ProvinceVector[] = [
  {
    id: "Groningen",
    path: "M435,53l-4,10l-1,9l3,3l5,3l5-1l9,1l11-4l7,4l4,1l-2,4l1,5l5,2l5,11l7,4l-4,4l-1,7l2,4l-1,10l4,2l10,13l13-11l5-1l-3-4l6-3l4-7l-1-7l10-10l-6-6l4-11l-3-11l5-11l-8-12l-14-11l-14-6l-10-8l-25-3l-13,6L435,53z",
    islands: ["M448,26c6,-4 15,-4 21,0c-4,5 -14,5 -21,0z"],
    x: 474,
    y: 84,
  },
  {
    id: "Friesland",
    path: "M368,141l-10-6l-12-1l-6-8l2-6l-5-4l4-1l1-3l-11,2l-4-3l-10,3l-5-2l-1-4l-11,2l-3-2l-6-4l2-8l-8,0l0-10l-11-2l-15-5l-1-3l-12-1l2-7l-3-10l3-5l3-3l5,1l6,6l14,3l4,6l6-1l3,5l5,1l7,0l12-3l11-2l14,2l10,11l14,6l12,1l8,13l1,5l4,1l7-4l11,4l-9-1l-5,1l-5-3l-3-3l1-9l4-10l-4-10l-5-11l-5-2l-1-5l2-4l-4-1l-7-4l-11,4l-12,3l-7,0l-5-1l-3-5l-6,1l-4-6l-14-3l-6-6l-5-1l-3,3l-3,5l3,10l-2,7l12,1l1,3l15,5l11,2l0,10l8,0l-2,8l6,4l3,2l11-2l1,4l5,2l10-3l4,3l11-2l-1,3l-4,1l5,4l-2,6l6,8l12,1l10,6L368,141z",
    islands: [
      "M232,84c9,-9 25,-12 36,-7c-4,8 -20,13 -36,7z",
      "M278,69c16,-11 39,-14 55,-9c-6,9 -35,14 -55,9z",
      "M343,53c15,-7 34,-8 47,-3c-7,7 -31,9 -47,3z",
      "M401,42c11,-5 24,-5 33,-1c-5,6 -20,6 -33,1z",
    ],
    x: 344,
    y: 112,
  },
  {
    id: "Drenthe",
    path: "M435,160l-3,11l3,8l5,3l11,1l5,6l-1,10l4,5l-1,10l5,4l2,10l7,1l3-1l4,8l12-1l7,4l3-2l4,4l12-3l3-12l8-1l2-8l-3-5l6-3l1-7l-3-3l6-10l-10,0l2-8l-3-1l-2-9l-11,0l-5-4l-3-8l-10,0l-5-7l-12,0L435,160z",
    x: 478,
    y: 198,
  },
  {
    id: "Overijssel",
    path: "M403,248l-11-2l-5-7l-9,0l-10,6l-12,1l-8-5l-13,5l-12-3l-3,8l-11,0l1,12l-7,10l2,8l-4,5l3,12l-3,11l5,6l-1,10l12,5l8,0l3,11l10,3l6-2l11,4l8-4l10-1l1,8l10,2l5,11l12-1l7-10l2-4l-1-11l4-5l-2-12l10-2l2-10l-5-4l1-10l-4-5l1-10l-5-6l-11-1l-5-3l-3-8l3-11L403,248z",
    x: 446,
    y: 298,
  },
  {
    id: "Flevoland",
    path: "M328,197l12,3l13-5l8,5l12-1l10-6l9,0l5,7l11,2l3-11l-3-8l-3-12l-6-3l2-6l-4-5l4-13l-2-10l4-14l12-13l5,1l7-4l2-4l1-10l-13,1l-4,10l-10-3l-1,5l-6-1l-5,5l-7-1l-6,6l1,11l-4,11l4,8l-4,4l5,7l-3,8l5,3l-3,6L328,197z",
    x: 344,
    y: 224,
  },
  {
    id: "Gelderland",
    path: "M386,346l-11-4l-6,2l-10-3l-3-11l-8,0l-12-5l1-10l-3-11l3-11l-3-12l4-5l-2-8l7-10l-1-12l-11-5l-5-1l-10,3l-1,10l-7,4l-11,0l-2,10l-11,2l-4-1l-1,5l-10,3l-5-3l-1,10l-12-1l-3,12l5,3l1,11l-3,5l6,5l-2,8l4,1l-1,7l8,3l1,11l7,4l-2,11l10,4l3-1l5,3l11-1l3,8l12,0l6,5l10-1l7,10l12-1l5,11l10-2l2,12l-4,5l1,11l-2,4l-7,10l-12,1l-5-11l-10,2l-1,8l-10,1l-8,4L386,346z",
    x: 378,
    y: 368,
  },
  {
    id: "Utrecht",
    path: "M282,246l11-2l2-10l11,0l7-4l1-10l10-3l5,1l11,5l1,12l-7,10l2,8l-4,5l3,11l-1,10l-1,11l-8-3l-4,1l-8-3l-1-11l-8-3l1-7l-4-1l2-8l-6-5l3-5l-1-11l-5-3l3-12L282,246z",
    x: 288,
    y: 312,
  },
  {
    id: "Noord-Holland",
    path: "M229,267l10-3l1-5l4,1l11-2l2-10l11,0l7-4l1-10l10-3l5,1l7-6l5-5l6,1l1-5l10,3l4-10l13-1l-12-2l-14,2l-11,2l-12,3l-7,0l-5-1l-3-5l-6,1l-4-6l-14-3l-6-6l-5-1l-3,3l-3,5l3,10l-2,7l-12,1l-1-3l-15,5l-11,2l0,10l-8,0l2-8l-6-4l-3-2l-11,2l-1-4l-5-2l-10,3l-4-3l-11,2l1-3l4-1l-5-4l2-6l-6-8l-12-1l-10-6l1,10l2,4l7-4l2-4l-1-10l-11,4l-4,1l-5,4l2,6l-6,8l-12-1l-10-6l1,10l2,4l7-4l2-4l-1-10l4,2l10,13l13-11l5-1l-3-4l6-3l4-7l-1-7l10-10l-6-6l4-11l-3-11l5-11l-8-12l-14-11l-14-6l-10-8l-25-3l-13,6l1,10l2,4l7-4l5,1l12-13l4-14l-2-10l4-13l-4-5l2-6l-6-3l3-4l5-1l13-11l13,11l4,2l-1,10l2,4l-1,7l-4,4l7,4l-1,10l-2,4l1,10l-4,2l-10-13L229,267z",
    islands: ["M192,107c7,-9 20,-13 26,-6c4,9 -7,25 -17,28c-8,2 -14,-14 -9,-22z"],
    x: 222,
    y: 196,
  },
  {
    id: "Zuid-Holland",
    path: "M229,267l10,3l1-5l4,1l11-2l2-10l11,0l7-4l1-10l10-3l5,3l-3,12l5,3l1,11l-3,5l6,5l-2,8l4,1l-1,7l8,3l1,11l8,3l4-1l8,3l1,11l-11,4l-3,11l-12,0l-6,11l-10-3l-2,10l-11,0l1-11l-5-3l-3-11l-13,5l-8-5l-12,1l-10,6l-9,0L229,267z",
    x: 204,
    y: 332,
  },
  {
    id: "Zeeland",
    path: "M163,401l13-5l3,11l5,3l-1,11l11,0l2-10l10,3l6-11l12,0l3-11l11-4l3,11l4,5l-2,11l-10,4l3,10l-11,2l-4-3l-10,3l-5-2l-1-4l-11,2l-3-2l-6-4l2-8l-8,0l0-10l-11-2L163,401z",
    x: 132,
    y: 432,
  },
  {
    id: "Noord-Brabant",
    path: "M271,412l11-4l1,11l8,3l4-1l8,3l1,11l11,4l10,1l7-10l12-1l7,10l12,1l5,11l10-2l-2,12l-10,2l2,11l1,10l-10,3l-1,11l-11,0l-2-10l-10-3l-6,11l-12,0l-3,11l-11,4l-3-11l-4-5l2-11l-10-4l2-11l-7-4l-1-11l-8-3l1-7L271,412z",
    x: 288,
    y: 458,
  },
  {
    id: "Limburg",
    path: "M439,462l1,11l-4,5l2,12l-10,2l-2,10l5,4l-1,10l4,5l-1,10l5,4l2,10l7,1l3-1l4,8l-12,5l-13-5l-3-11l-5-3l1-11l-11,0l-2,10l-10-3l6-11l12,0l3-11l11-4l3,11l4,5l-2,11l10-2l-2-11l10-2l2-12l4-5l-1-11l4-5l-1-11L439,462z",
    x: 400,
    y: 552,
  },
];

const META_BY_ID: Record<string, DutchProvinceMeta> = Object.fromEntries(
  DUTCH_PROVINCES.map((p) => [p.id, p])
);

export default function NetherlandsMap({
  data,
  mapClassName = "max-h-[460px]",
  selectedProvince,
  onSelectProvince,
}: NetherlandsMapProps) {
  const locale = useLocale() as "ar" | "en" | "nl";
  const tpm = useTranslations("provinceMap");
  const [hovered, setHovered] = useState<string | null>(null);
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const activeSelectedId = selectedProvince !== undefined ? selectedProvince : internalSelected;

  const handleSelect = (id: string) => {
    if (onSelectProvince) {
      onSelectProvince(id);
    } else {
      setInternalSelected((prev) => (prev === id ? null : id));
    }
  };

  const total = useMemo(() => data.reduce((s, p) => s + p.count, 0), [data]);

  const byId = useMemo(() => {
    const m: Record<string, number> = {};
    data.forEach((p) => {
      m[p.name] = p.count;
    });
    return m;
  }, [data]);

  const count = (id: string) => byId[id] ?? 0;
  const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");

  const handleMouseMove = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: e.clientX - r.left + 14, y: e.clientY - r.top + 14 });
  };

  const activeVector = hovered ? PROVINCE_VECTORS.find((p) => p.id === hovered) : null;
  const activeMeta = hovered ? META_BY_ID[hovered] : null;
  const activeCount = hovered ? count(hovered) : 0;
  const activePct = pct(activeCount);
  const selectedMeta = activeSelectedId ? META_BY_ID[activeSelectedId] : null;
  const selectedCount = selectedMeta ? count(selectedMeta.id) : 0;

  return (
    <div
      className="relative w-full h-full flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden select-none"
      onMouseMove={handleMouseMove}
    >
      {/* ── Pastel Vector Map (matches custom illustration without top banner) ── */}
      <div className={`flex-1 flex items-center justify-center p-3 sm:p-4 min-h-0 ${mapClassName}`}>
        <svg
          viewBox="60 25 510 610"
          className="w-full h-full max-h-[540px]"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={tpm("headerTitle")}
        >
          {/* Decorative Afsluitdijk connector between North Holland & Friesland */}
          <path
            d="M242,144 L290,115"
            stroke="#1e293b"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.55"
          />

          {PROVINCE_VECTORS.map((v) => {
            const meta = META_BY_ID[v.id];
            if (!meta) return null;
            const isHov = hovered === v.id;
            const isSel = activeSelectedId === v.id;
            const isActive = isHov || isSel;
            const combinedPath = v.islands ? `${v.path} ${v.islands.join(" ")}` : v.path;

            return (
              <g
                key={v.id}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHovered(v.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => handleSelect(v.id)}
              >
                <path
                  id={meta.isoCode}
                  d={combinedPath}
                  strokeLinejoin="round"
                  className={`province-path ${isSel ? "active-prov" : ""}`}
                  style={{
                    fill: meta.color,
                    stroke: isSel ? "#0f172a" : "#1e293b",
                    strokeWidth: isSel ? 2.8 : isHov ? 2.2 : 1.5,
                    filter: isSel
                      ? "saturate(1.25) drop-shadow(0px 8px 14px rgba(15, 23, 42, 0.28))"
                      : isHov
                        ? "brightness(0.93) drop-shadow(0px 6px 10px rgba(30, 58, 95, 0.24))"
                        : "none",
                    transform: isActive ? "translateY(-2px)" : "translateY(0px)",
                    transition: "all 0.25s ease",
                  }}
                />
              </g>
            );
          })}

          {/* ── Province Name + Optional Live Count Labels ── */}
          {PROVINCE_VECTORS.map((v) => {
            const meta = META_BY_ID[v.id];
            if (!meta) return null;
            const c = count(v.id);
            const label = meta[locale];
            const isSel = activeSelectedId === v.id;

            return (
              <g key={`lbl-${v.id}`} style={{ pointerEvents: "none" }}>
                <text
                  x={v.x}
                  y={c > 0 ? v.y - 6 : v.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#0f172a"
                  fontSize={isSel ? "11.5" : "10"}
                  fontWeight="800"
                  style={{
                    paintOrder: "stroke",
                    stroke: "rgba(255,255,255,0.85)",
                    strokeWidth: "3px",
                    strokeLinejoin: "round",
                  }}
                >
                  {label}
                </text>
                {c > 0 && (
                  <g>
                    <rect
                      x={v.x - 16}
                      y={v.y + 4}
                      width="32"
                      height="16"
                      rx="8"
                      fill="#0f172a"
                      opacity="0.86"
                    />
                    <text
                      x={v.x}
                      y={v.y + 12.5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#ffffff"
                      fontSize="9.5"
                      fontWeight="900"
                      fontFamily={locale === "ar" ? undefined : "system-ui, -apple-system, sans-serif"}
                    >
                      {formatLocalizedNumber(c, locale)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected province quick strip */}
      <div className="mx-3 mb-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
        {selectedMeta ? (
          <span>
            {tpm("selectedProvinceLabel")}{" "}
            <span className="text-[#1a5632] dark:text-emerald-400 font-black">
              {selectedMeta[locale]} ({selectedMeta.isoCode})
            </span>{" "}
            | {tpm("totalRegisteredLabel")}{" "}
            <strong className="text-[#0f766e] dark:text-emerald-300 font-black">
              {formatLocalizedNumber(selectedCount, locale)}
            </strong>{" "}
            {tpm("memberUnit")}
          </span>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">{tpm("clickHint")}</span>
        )}
      </div>

      {/* ── Hover Glass Tooltip ── */}
      {hovered && activeVector && activeMeta && (
        <div
          style={{
            position: "absolute",
            left: tooltipPos.x,
            top: tooltipPos.y,
            pointerEvents: "none",
            zIndex: 50,
          }}
          className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl py-2.5 px-3.5 shadow-xl min-w-[155px]"
        >
          <div className="flex items-center gap-2 mb-1">
            <span
              className="w-3 h-3 rounded-full border border-slate-700/40 shrink-0"
              style={{ backgroundColor: activeMeta.color }}
            />
            <p className="text-sm font-black text-slate-900 dark:text-white leading-tight">
              {activeMeta[locale]}
            </p>
          </div>
          <p className="text-[10px] font-mono text-slate-400 mb-1.5">{activeMeta.isoCode}</p>
          <div className="flex items-baseline gap-2 text-xs">
            <span className="font-black text-[#0f766e] dark:text-emerald-400 text-base">
              {formatLocalizedNumber(activeCount, locale)}
            </span>
            <span className="text-slate-500 dark:text-slate-400">{tpm("memberUnit")}</span>
            {total > 0 && (
              <span className="ms-auto text-[11px] font-bold text-slate-500">
                {formatLocalizedNumber(activePct, locale)}%
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
