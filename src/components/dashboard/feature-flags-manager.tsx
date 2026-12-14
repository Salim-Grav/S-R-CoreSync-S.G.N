"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SlidersHorizontal, Loader2, Eye, Power } from "lucide-react";

interface FeatureFlagRow {
  id: string;
  key: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  category: "active_core" | "smart_tools" | "economic" | "community";
  isEnabled: boolean;
  isVisible: boolean;
  routePath: string;
  description: string;
}

export function FeatureFlagsManager() {
  const t = useTranslations("featureFlags");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [flags, setFlags] = useState<FeatureFlagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const loadFlags = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/feature-flags", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setFlags(data.flags || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  const updateFlag = async (
    row: FeatureFlagRow,
    patch: { isEnabled?: boolean; isVisible?: boolean }
  ) => {
    setSavingKey(row.key);
    try {
      const res = await fetch("/api/admin/feature-flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: row.key, ...patch }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.flags)) {
          setFlags(data.flags);
        }
        setNotice(t("saved"));
        setTimeout(() => setNotice(""), 2500);
      }
    } finally {
      setSavingKey(null);
    }
  };

  const activeCount = flags.filter((f) => f.isEnabled).length;
  const disabledCount = flags.filter((f) => !f.isEnabled).length;

  const categories: Array<{ id: FeatureFlagRow["category"]; title: string }> = [
    { id: "active_core", title: t("categoryActiveCore") },
    { id: "smart_tools", title: t("categorySmartTools") },
    { id: "economic", title: t("categoryEconomic") },
    { id: "community", title: t("categoryCommunity") },
  ];

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-6 h-6 text-[#1a5632]" />
            <span>{t("adminTitle")}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{t("adminSubtitle")}</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2 text-center">
            <span className="text-[11px] font-bold text-emerald-700 block">{t("activeServicesCount")}</span>
            <span className="text-lg font-black font-mono text-emerald-800" dir="ltr">{activeCount}</span>
          </div>
          <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-2 text-center">
            <span className="text-[11px] font-bold text-slate-600 block">{t("disabledServicesCount")}</span>
            <span className="text-lg font-black font-mono text-slate-800" dir="ltr">{disabledCount}</span>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#1a5632]" />
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((cat) => {
            const list = flags.filter((f) => f.category === cat.id);
            if (list.length === 0) return null;
            return (
              <div key={cat.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-black text-sm text-slate-800">
                  {cat.title}
                </div>
                <div className="divide-y divide-slate-100">
                  {list.map((row) => {
                    const busy = savingKey === row.key;
                    const displayName =
                      locale === "nl"
                        ? row.nameNl || row.nameAr
                        : locale === "en"
                          ? row.nameEn || row.nameAr
                          : row.nameAr;

                    return (
                      <div
                        key={row.key}
                        className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{displayName}</span>
                            <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded" dir="ltr">
                              {row.routePath || row.key}
                            </span>
                          </div>
                          {row.description && (
                            <p className="text-xs text-slate-500">{row.description}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => updateFlag(row, { isEnabled: !row.isEnabled })}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              row.isEnabled
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-slate-100 text-slate-600 border-slate-300"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{row.isEnabled ? t("enabled") : t("disabled")}</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy || !row.isEnabled}
                            onClick={() => updateFlag(row, { isVisible: !row.isVisible })}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                              row.isVisible && row.isEnabled
                                ? "bg-amber-500 text-slate-950 border-amber-500"
                                : "bg-white text-slate-500 border-slate-200"
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{row.isVisible && row.isEnabled ? t("visible") : t("hidden")}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
