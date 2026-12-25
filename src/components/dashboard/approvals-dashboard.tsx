"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, XCircle, Clock, Download, Copy, RotateCcw } from "lucide-react";

type SocialPlatform = "facebook" | "telegram" | "instagram" | "linkedin" | "x" | "tiktok";

interface PlatformStatus {
  platform: SocialPlatform;
  status: "published" | "failed" | "manual_ready" | "skipped";
  externalId?: string | null;
  error?: string | null;
}

interface SocialImages {
  landscape?: string;
  square?: string;
  vertical?: string;
}

export interface ApprovalItem {
  id: string;
  titleAr: string;
  excerptAr: string;
  type: "ACTION_PLAN" | "MEDIA_POST" | "INITIATIVE";
  submittedBy: string;
  status: string;
  facebookPostId?: string | null;
  telegramMessageId?: string | null;
  socialImages?: SocialImages | null;
  platformResults?: Record<string, PlatformStatus>;
}

const ALL_PLATFORMS: { key: SocialPlatform; label: string }[] = [
  { key: "facebook", label: "Facebook" },
  { key: "telegram", label: "Telegram" },
  { key: "instagram", label: "Instagram" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "x", label: "X" },
  { key: "tiktok", label: "TikTok" },
];

export default function ApprovalsDashboard({
  initialItems = [],
}: {
  initialItems: ApprovalItem[];
}) {
  const t = useTranslations("approvalsDashboard");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [items, setItems] = useState<ApprovalItem[]>(initialItems);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [selectedPlatforms, setSelectedPlatforms] = useState<Record<string, SocialPlatform[]>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const getPlatforms = (id: string): SocialPlatform[] =>
    selectedPlatforms[id] ?? ["facebook", "telegram"];

  const togglePlatform = (id: string, platform: SocialPlatform) => {
    setSelectedPlatforms((prev) => {
      const current = prev[id] ?? ["facebook", "telegram"];
      const exists = current.includes(platform);
      return {
        ...prev,
        [id]: exists ? current.filter((p) => p !== platform) : [...current, platform],
      };
    });
  };

  async function handleAction(
    id: string,
    action: "APPROVE" | "CHANGES_REQUESTED" | "REJECT",
    platformsOverride?: SocialPlatform[]
  ) {
    setLoadingId(id);
    try {
      const platforms =
        action === "APPROVE" ? platformsOverride ?? getPlatforms(id) : [];
      const res = await fetch(`/api/posts/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewNote: note[id] || "",
          syncToFacebook: platforms.includes("facebook"),
          platforms,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("actionFailed"));

      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: data.post.status,
                facebookPostId: data.post.facebookPostId,
                telegramMessageId: data.post.telegramMessageId,
                socialImages: data.socialImages ?? item.socialImages,
                platformResults: data.platformResults ?? item.platformResults,
              }
            : item
        )
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : t("actionFailed"));
    } finally {
      setLoadingId(null);
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="mx-auto max-w-5xl p-6 space-y-6">
      <header className="border-b border-[#c8a84e]/25 pb-4">
        <h1 className="text-2xl font-bold text-[#1a5632] dark:text-white">
          {t("title")}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t("subtitle")}
        </p>
      </header>

      <div className="space-y-4">
        {items.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">{t("empty")}</p>
        ) : (
          items.map((item) => {
            const chosen = getPlatforms(item.id);
            const results = item.platformResults ? Object.values(item.platformResults) : [];
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[#1a5632]/15 dark:border-[#c8a84e]/25 bg-white dark:bg-slate-900/60 p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="inline-block rounded-full bg-[#c8a84e]/15 px-3 py-1 text-xs font-bold text-[#8a6d1f] dark:text-[#f3e4b2] mb-2">
                      {item.type}
                    </span>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {item.titleAr}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {item.excerptAr}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                      {t("submittedBy", { name: item.submittedBy })}
                    </p>
                  </div>

                  <span className="rounded-lg bg-[#1a5632]/10 dark:bg-white/10 px-3 py-1 text-xs font-semibold text-[#1a5632] dark:text-slate-200">
                    {item.status}
                  </span>
                </div>

                {/* Platform checkboxes */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {t("selectPlatforms")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ALL_PLATFORMS.map((p) => {
                      const active = chosen.includes(p.key);
                      return (
                        <label
                          key={p.key}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? "border-[#c8a84e] bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#f3e4b2]"
                              : "border-slate-200 dark:border-white/15 text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => togglePlatform(item.id, p.key)}
                            className="accent-[#1a5632]"
                          />
                          <span>{p.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Per-platform publish statuses */}
                {results.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {results.map((r) => (
                      <div
                        key={r.platform}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                          r.status === "published"
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : r.status === "failed"
                            ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {r.status === "published" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : r.status === "failed" ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span className="font-bold capitalize">{r.platform}:</span>
                        <span>
                          {r.status === "published"
                            ? t("statusPublished")
                            : r.status === "failed"
                            ? t("statusFailed")
                            : t("statusManual")}
                        </span>
                        {r.status === "failed" && (
                          <button
                            type="button"
                            onClick={() => handleAction(item.id, "APPROVE", [r.platform])}
                            className="inline-flex items-center gap-1 underline font-bold ms-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t("retryPlatform")}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Social image downloads & copy text helper */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.socialImages?.landscape && (
                    <a
                      href={item.socialImages.landscape}
                      download
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c8a84e]"
                    >
                      <Download className="w-3 h-3" />
                      <span>{t("downloadLandscape")}</span>
                    </a>
                  )}
                  {item.socialImages?.square && (
                    <a
                      href={item.socialImages.square}
                      download
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c8a84e]"
                    >
                      <Download className="w-3 h-3" />
                      <span>{t("downloadSquare")}</span>
                    </a>
                  )}
                  {item.socialImages?.vertical && (
                    <a
                      href={item.socialImages.vertical}
                      download
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c8a84e]"
                    >
                      <Download className="w-3 h-3" />
                      <span>{t("downloadVertical")}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => copyText(item.id, `${item.titleAr}\n\n${item.excerptAr}`.trim())}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c8a84e]"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === item.id ? t("copied") : t("copyText")}</span>
                  </button>
                </div>

                <textarea
                  placeholder={t("notePlaceholder")}
                  value={note[item.id] || ""}
                  onChange={(e) =>
                    setNote((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5 text-sm outline-none focus:border-[#c8a84e]"
                  rows={2}
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    disabled={loadingId === item.id}
                    onClick={() => handleAction(item.id, "APPROVE")}
                    className="rounded-xl bg-[#1a5632] px-4 py-2 text-sm font-medium text-white hover:bg-[#144427] disabled:opacity-50 transition-colors"
                  >
                    {loadingId === item.id ? t("processing") : t("approveSelectedBtn")}
                  </button>

                  <button
                    disabled={loadingId === item.id}
                    onClick={() => handleAction(item.id, "CHANGES_REQUESTED")}
                    className="rounded-xl border border-[#c8a84e]/50 px-4 py-2 text-sm font-medium text-[#8a6d1f] dark:text-[#f3e4b2] hover:bg-[#c8a84e]/10 transition-colors"
                  >
                    {t("changesBtn")}
                  </button>

                  <button
                    disabled={loadingId === item.id}
                    onClick={() => handleAction(item.id, "REJECT")}
                    className="rounded-xl border border-red-500/40 px-4 py-2 text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    {t("rejectBtn")}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
