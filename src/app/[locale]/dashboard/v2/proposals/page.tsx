"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { CheckCircle2, Clock, FileText, Loader2, MessageSquareWarning, Plus, XCircle } from "lucide-react";

interface ProposalItem {
  id: string;
  unitId: string;
  title: string;
  summary: string;
  details: string | null;
  budgetEstimate: string | null;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  chairmanComment: string | null;
  createdAt: string;
  unit: { id: string; code: string; nameAr: string; nameNl: string | null; nameEn: string | null };
}

export default function V2ProposalsPage() {
  const t = useTranslations("proposalsWorkflow");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [isChairman, setIsChairman] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [commentById, setCommentById] = useState<Record<string, string>>({});

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [budgetEstimate, setBudgetEstimate] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/proposals", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setProposals(data.proposals || []);
        setIsChairman(Boolean(data.isChairman));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, summary, details, budgetEstimate }),
      });
      if (res.ok) {
        setTitle("");
        setSummary("");
        setDetails("");
        setBudgetEstimate("");
        await load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, action: "approve" | "request_changes" | "reject") => {
    setReviewingId(id);
    try {
      const res = await fetch(`/api/proposals/${id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, chairmanComment: commentById[id] || "" }),
      });
      if (res.ok) {
        await load();
      }
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <V2Shell active="proposals" section="today">
      <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#1a5632]" />
            <span>{t("title")}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{t("subtitle")}</p>
        </div>

        {/* Submit Proposal Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
          <h2 className="font-black text-sm text-slate-800">{t("newProposalTitle")}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("titlePlaceholder")}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
            />
            <input
              type="text"
              value={budgetEstimate}
              onChange={(e) => setBudgetEstimate(e.target.value)}
              placeholder={t("budgetPlaceholder")}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
            />
          </div>
          <input
            type="text"
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={t("summaryPlaceholder")}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
          />
          <textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t("detailsPlaceholder")}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{t("submitBtn")}</span>
          </button>
        </form>

        {/* Proposals List */}
        <div className="space-y-4">
          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#1a5632]" />
            </div>
          ) : proposals.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              {t("empty")}
            </div>
          ) : (
            proposals.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[10px] font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full mb-1">
                      {p.unit.nameAr}
                    </span>
                    <h3 className="font-black text-base text-slate-900">{p.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">{p.summary}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                      p.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : p.status === "changes_requested"
                          ? "bg-amber-100 text-amber-800"
                          : p.status === "rejected"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {p.status === "approved" && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {p.status === "changes_requested" && <MessageSquareWarning className="w-3.5 h-3.5" />}
                    {p.status === "rejected" && <XCircle className="w-3.5 h-3.5" />}
                    {p.status === "pending" && <Clock className="w-3.5 h-3.5" />}
                    <span>{t(`status.${p.status}`)}</span>
                  </span>
                </div>

                {p.chairmanComment && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900">
                    <strong>{t("chairmanNoteLabel")}:</strong> {p.chairmanComment}
                  </div>
                )}

                {isChairman && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={commentById[p.id] || ""}
                      onChange={(e) => setCommentById((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder={t("commentPlaceholder")}
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={reviewingId === p.id}
                      onClick={() => handleReview(p.id, "approve")}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {t("actionApprove")}
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === p.id}
                      onClick={() => handleReview(p.id, "request_changes")}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      {t("actionRequestChanges")}
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === p.id}
                      onClick={() => handleReview(p.id, "reject")}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {t("actionReject")}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </V2Shell>
  );
}
