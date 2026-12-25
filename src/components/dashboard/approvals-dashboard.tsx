"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

export interface ApprovalItem {
  id: string;
  titleAr: string;
  excerptAr: string;
  type: "ACTION_PLAN" | "MEDIA_POST" | "INITIATIVE";
  submittedBy: string;
  status: string;
  facebookPostId?: string | null;
}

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

  async function handleAction(
    id: string,
    action: "APPROVE" | "CHANGES_REQUESTED" | "REJECT",
    syncToFacebook = true
  ) {
    setLoadingId(id);
    try {
      const res = await fetch(`/api/posts/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewNote: note[id] || "",
          syncToFacebook,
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
          items.map((item) => (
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
                  onClick={() => handleAction(item.id, "APPROVE", true)}
                  className="rounded-xl bg-[#1a5632] px-4 py-2 text-sm font-medium text-white hover:bg-[#144427] disabled:opacity-50 transition-colors"
                >
                  {loadingId === item.id ? t("processing") : t("approveBtn")}
                </button>

                <button
                  disabled={loadingId === item.id}
                  onClick={() =>
                    handleAction(item.id, "CHANGES_REQUESTED", false)
                  }
                  className="rounded-xl border border-[#c8a84e]/50 px-4 py-2 text-sm font-medium text-[#8a6d1f] dark:text-[#f3e4b2] hover:bg-[#c8a84e]/10 transition-colors"
                >
                  {t("changesBtn")}
                </button>

                <button
                  disabled={loadingId === item.id}
                  onClick={() => handleAction(item.id, "REJECT", false)}
                  className="rounded-xl border border-red-500/40 px-4 py-2 text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  {t("rejectBtn")}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
