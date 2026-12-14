"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CreditCard,
  Search,
  RefreshCw,
  Plus,
  Sparkles,
  CheckCircle2,
  PauseCircle,
  XCircle,
  QrCode,
  Printer,
  CalendarClock,
  X,
  Loader2,
} from "lucide-react";
import { MEMBERSHIP_CARD_TYPES } from "@/lib/membership-cards";
import { SITE_URL } from "@/lib/site";

interface CardMemberInfo {
  id: string;
  memberNumber: number | null;
  nameAr: string;
  nameNl: string;
  nlCity: string;
  nlProvincie: string;
  status: string;
  plan: string | null;
}

interface AdminCardRow {
  id: string;
  memberId: string;
  cardNumber: string;
  qrToken: string;
  issueDate: string;
  expiryDate: string;
  membershipType: string;
  cardStatus: "active" | "suspended" | "expired";
  member: CardMemberInfo;
}

interface CardStats {
  totalCards: number;
  activeCards: number;
  suspendedCards: number;
  expiredCards: number;
  approvedWithoutCard: number;
}

export function MembershipCardsManager() {
  const t = useTranslations("membershipCardsAdmin");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [cards, setCards] = useState<AdminCardRow[]>([]);
  const [eligibleMembers, setEligibleMembers] = useState<CardMemberInfo[]>([]);
  const [stats, setStats] = useState<CardStats>({
    totalCards: 0,
    activeCards: 0,
    suspendedCards: 0,
    expiredCards: 0,
    approvedWithoutCard: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended" | "expired">("all");

  // Single issue form state
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedType, setSelectedType] = useState<string>("عادي");
  const [customExpiry, setCustomExpiry] = useState("");

  // Digital card print/preview modal
  const [previewCard, setPreviewCard] = useState<AdminCardRow | null>(null);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/admin/membership-cards?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setCards(data.cards || []);
      if (data.stats) setStats(data.stats);
      setEligibleMembers(data.eligibleMembers || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCards();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCards]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const handleBatchGenerate = async () => {
    setBatchBusy(true);
    try {
      const res = await fetch("/api/admin/membership-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batch_generate",
          membershipType: selectedType,
          ...(customExpiry ? { expiryDate: customExpiry } : {}),
        }),
      });
      if (res.ok) {
        showNotice(t("batchDoneMsg"));
        await loadCards();
      }
    } finally {
      setBatchBusy(false);
    }
  };

  const handleIssueSingle = async () => {
    if (!selectedMemberId) return;
    setBusyId("issue-single");
    try {
      const res = await fetch("/api/admin/membership-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: selectedMemberId,
          membershipType: selectedType,
          ...(customExpiry ? { expiryDate: customExpiry } : {}),
        }),
      });
      if (res.ok) {
        setSelectedMemberId("");
        showNotice(t("cardGeneratedMsg"));
        await loadCards();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCardAction = async (
    id: string,
    payload: Record<string, unknown>
  ) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/membership-cards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      if (res.ok) {
        await loadCards();
      }
    } finally {
      setBusyId(null);
    }
  };

  const renderStatusBadge = (status: AdminCardRow["cardStatus"]) => {
    if (status === "active") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {t("statusActive")}
        </span>
      );
    }
    if (status === "suspended") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
          <PauseCircle className="w-3.5 h-3.5" />
          {t("statusSuspended")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-xs font-bold">
        <XCircle className="w-3.5 h-3.5" />
        {t("statusExpired")}
      </span>
    );
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-[#1a5632]" />
            <span>{t("title")}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{t("subtitle")}</p>
        </div>

        <button
          type="button"
          onClick={handleBatchGenerate}
          disabled={batchBusy || stats.approvedWithoutCard === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs sm:text-sm font-bold shadow disabled:opacity-50 cursor-pointer"
        >
          {batchBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#c8a84e]" />}
          <span>
            {batchBusy ? t("batchGenerating") : `${t("batchGenerateBtn")} (${stats.approvedWithoutCard})`}
          </span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-800">
          {notice}
        </div>
      )}

      {/* KPI Cards (Standard Western Digits 0123456789) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-bold">{t("totalCards")}</p>
          <p className="text-2xl font-black font-mono text-slate-900 mt-1" dir="ltr">{stats.totalCards}</p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4">
          <p className="text-xs text-emerald-700 font-bold">{t("activeCards")}</p>
          <p className="text-2xl font-black font-mono text-emerald-700 mt-1" dir="ltr">{stats.activeCards}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-4">
          <p className="text-xs text-amber-700 font-bold">{t("suspendedCards")}</p>
          <p className="text-2xl font-black font-mono text-amber-700 mt-1" dir="ltr">{stats.suspendedCards}</p>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-4">
          <p className="text-xs text-rose-700 font-bold">{t("expiredCards")}</p>
          <p className="text-2xl font-black font-mono text-rose-700 mt-1" dir="ltr">{stats.expiredCards}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-500 font-bold">{t("withoutCard")}</p>
          <p className="text-2xl font-black font-mono text-slate-900 mt-1" dir="ltr">{stats.approvedWithoutCard}</p>
        </div>
      </div>

      {/* Single Member Card Issue Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-bold text-slate-700">{t("selectMember")}</label>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="">{t("selectMember")}</option>
              {eligibleMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nameAr} — {m.nlCity}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">{t("selectType")}</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
            >
              {MEMBERSHIP_CARD_TYPES.map((mt) => (
                <option key={mt} value={mt}>
                  {mt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <input
              type="date"
              dir="ltr"
              value={customExpiry}
              onChange={(e) => setCustomExpiry(e.target.value)}
              aria-label={t("expiryDateLabel")}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono text-slate-900"
            />
            <button
              type="button"
              onClick={handleIssueSingle}
              disabled={!selectedMemberId || busyId === "issue-single"}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t("issueSingleBtn")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className={`w-4 h-4 text-slate-400 absolute top-3 ${isRtl ? "right-3" : "left-3"}`} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className={`w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-900 ${
              isRtl ? "pr-9 pl-3" : "pl-9 pr-3"
            }`}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["all", "active", "suspended", "expired"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {st === "all"
                ? t("filterAll")
                : st === "active"
                  ? t("filterActive")
                  : st === "suspended"
                    ? t("filterSuspended")
                    : t("filterExpired")}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#1a5632]" />
          </div>
        ) : cards.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">{t("noCardsFound")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-start font-bold">{t("colCardNumber")}</th>
                  <th className="py-3 px-4 text-start font-bold">{t("colMember")}</th>
                  <th className="py-3 px-4 text-start font-bold">{t("colType")}</th>
                  <th className="py-3 px-4 text-start font-bold">{t("colIssueDate")}</th>
                  <th className="py-3 px-4 text-start font-bold">{t("colExpiryDate")}</th>
                  <th className="py-3 px-4 text-start font-bold">{t("colStatus")}</th>
                  <th className="py-3 px-4 text-end font-bold">{t("colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cards.map((card) => (
                  <tr key={card.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-black text-slate-900" dir="ltr">
                      {card.cardNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{card.member.nameAr}</p>
                      <p className="text-[11px] text-slate-500">
                        {card.member.nameNl} • {card.member.nlCity}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={card.membershipType}
                        disabled={busyId === card.id}
                        onChange={(e) =>
                          handleCardAction(card.id, { membershipType: e.target.value })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800"
                      >
                        {MEMBERSHIP_CARD_TYPES.map((mt) => (
                          <option key={mt} value={mt}>
                            {mt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600" dir="ltr">
                      {card.issueDate}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900" dir="ltr">
                      {card.expiryDate}
                    </td>
                    <td className="py-3 px-4">{renderStatusBadge(card.cardStatus)}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCardAction(card.id, { action: "renew" })}
                          disabled={busyId === card.id}
                          title={t("renewYear")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>{t("renewYear")}</span>
                        </button>

                        {card.cardStatus === "suspended" ? (
                          <button
                            type="button"
                            onClick={() => handleCardAction(card.id, { action: "activate" })}
                            disabled={busyId === card.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold cursor-pointer"
                          >
                            <span>{t("activateCard")}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCardAction(card.id, { action: "suspend" })}
                            disabled={busyId === card.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                          >
                            <span>{t("suspendCard")}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCardAction(card.id, { action: "regenerate_qr" })}
                          disabled={busyId === card.id}
                          title={t("regenerateQr")}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setPreviewCard(card)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>{t("previewCard")}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Digital Membership Card Preview & Print Modal */}
      {previewCard && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between no-print">
              <h3 className="font-black text-slate-900 text-base">{t("previewCard")}</h3>
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Card Visual */}
            <div className="relative w-full aspect-[1.586/1] rounded-2xl bg-gradient-to-br from-[#1a5632] via-[#134025] to-[#0a2415] text-white p-5 flex flex-col justify-between overflow-hidden shadow-xl border border-amber-400/40">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/logo.png"
                    alt="SGN"
                    className="w-10 h-10 rounded-full border border-[#c8a84e] bg-white object-contain p-0.5"
                  />
                  <div>
                    <p className="text-xs font-black text-white">الجالية السورية في هولندا</p>
                    <p className="text-[10px] text-amber-300 font-mono">SGN DIGITAL MEMBER PASS</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                  {previewCard.membershipType}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 my-auto">
                <div className="min-w-0">
                  <p className="text-lg font-black text-white truncate">{previewCard.member.nameAr}</p>
                  <p className="text-xs text-emerald-200 truncate" dir="ltr">
                    {previewCard.member.nameNl}
                  </p>
                  <p className="text-[11px] text-emerald-100/80 mt-1">
                    {previewCard.member.nlCity} ({previewCard.member.nlProvincie})
                  </p>
                </div>

                <div className="bg-white p-1.5 rounded-xl shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                      `${SITE_URL}/ar/verify-card?code=${encodeURIComponent(previewCard.qrToken)}`
                    )}&margin=2`}
                    alt="QR"
                    className="w-20 h-20"
                  />
                </div>
              </div>

              <div className="flex items-end justify-between border-t border-white/15 pt-2.5 text-[11px]">
                <div>
                  <span className="text-emerald-300/75 block text-[9px]">{t("colCardNumber")}</span>
                  <span className="font-mono font-black text-sm" dir="ltr">
                    {previewCard.cardNumber}
                  </span>
                </div>
                <div className="text-end">
                  <span className="text-emerald-300/75 block text-[9px]">{t("colExpiryDate")}</span>
                  <span className="font-mono font-bold" dir="ltr">
                    {previewCard.expiryDate}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 text-center no-print">{t("qrVerifyNote")}</p>

            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t("close")}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t("printCard")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
