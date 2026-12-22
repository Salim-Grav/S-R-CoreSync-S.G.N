"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Printer, Loader2 } from "lucide-react";
import {
  Cr80CardFront,
  Cr80CardBack,
  type Cr80CardData,
} from "@/components/membership/cr80-card";
import { formatWesternDate, getEffectiveCardStatus } from "@/lib/membership-cards";

export default function IsolatedCr80PrintPage() {
  const { id } = useParams<{ id: string }>();
  const locale = useLocale();
  const t = useTranslations("membershipCardsAdmin");

  const [card, setCard] = useState<Cr80CardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [paperMode, setPaperMode] = useState<"cr80" | "a4">("cr80");

  useEffect(() => {
    if (!id) return;
    fetch(`/api/member/${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (!m) return;
        const mc = m.membershipCard;
        const cardNumber =
          mc?.cardNumber ||
          (m.memberNumber ? `SGN-2026-${String(m.memberNumber).padStart(5, "0")}` : "SGN-2026-00001");
        const expiryDate = formatWesternDate(mc?.expiryDate) || "2027-12-31";
        const effectiveStatus = mc
          ? getEffectiveCardStatus({ cardStatus: mc.cardStatus, expiryDate: mc.expiryDate })
          : "active";

        setCard({
          memberId: m.id,
          cardNumber,
          qrToken: mc?.qrToken || cardNumber,
          expiryDate,
          membershipType: mc?.membershipType || t("typeRegular"),
          cardStatus: effectiveStatus,
          nameAr: m.nameAr,
          nameNl: m.nameNl,
          city: m.nlCity,
          province: m.nlProvincie,
          avatar: m.avatar,
        });
      })
      .finally(() => setLoading(false));
  }, [id, t]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="w-8 h-8 animate-spin text-[#1a5632]" />
      </div>
    );
  }

  if (!card) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm font-bold text-slate-600">
        {t("noCardsFound")}
      </div>
    );
  }

  const statusLabel =
    card.cardStatus === "active"
      ? t("statusActive")
      : card.cardStatus === "suspended"
        ? t("statusSuspended")
        : t("statusExpired");

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white p-6 print:p-0">
      <style>{`
        @media print {
          @page {
            size: ${paperMode === "cr80" ? "85.6mm 54mm" : "A4 portrait"};
            margin: ${paperMode === "cr80" ? "0" : "12mm"};
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .cr80-print-sheet {
            width: ${paperMode === "cr80" ? "85.6mm" : "85.6mm"} !important;
            height: ${paperMode === "cr80" ? "53.98mm" : "53.98mm"} !important;
            page-break-after: always;
            break-after: page;
          }
          .cr80-print-sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Toolbar (hidden when printing) */}
      <div
        dir={locale === "ar" ? "rtl" : "ltr"}
        className="no-print max-w-2xl mx-auto mb-6 bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaperMode("cr80")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              paperMode === "cr80"
                ? "bg-[#1a5632] text-white border-[#1a5632]"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            {t("printModeCr80")}
          </button>
          <button
            type="button"
            onClick={() => setPaperMode("a4")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              paperMode === "a4"
                ? "bg-[#1a5632] text-white border-[#1a5632]"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            {t("printModeA4")}
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs font-black cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>{t("printCard")}</span>
        </button>
      </div>

      {/* Front + Back CR80 Sheets */}
      <div className="max-w-md mx-auto space-y-6 print:max-w-none print:space-y-0">
        <div className="cr80-print-sheet">
          <p className="no-print text-xs font-bold text-slate-500 mb-1.5">{t("frontFace")}</p>
          <Cr80CardFront
            card={card}
            statusLabel={statusLabel}
            cardNumberLabel={t("colCardNumber")}
            expiryLabel={t("colExpiryDate")}
          />
        </div>

        <div className="cr80-print-sheet">
          <p className="no-print text-xs font-bold text-slate-500 mb-1.5">{t("backFace")}</p>
          <Cr80CardBack card={card} />
        </div>
      </div>
    </div>
  );
}
