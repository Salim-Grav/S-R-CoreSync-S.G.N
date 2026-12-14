"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { CardDisplayStatus } from "@/lib/card-display";

/**
 * أنماط الطباعة: تطبع البطاقة فقط بمقاس بطاقة البنك (85.6mm × 53.98mm) على صفحة 100mm × 70mm.
 * تعمل مع أي عنصر يحمل الصنف `sgn-card-print` (البطاقة في الصفحات العامة أو معاينة لوحة التحكم).
 */
export const MEMBERSHIP_CARD_PRINT_CSS = `
@media print {
  @page { size: 100mm 70mm; margin: 0; }
  body {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    background: #ffffff !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  body * { visibility: hidden !important; }
  .sgn-card-print, .sgn-card-print * { visibility: visible !important; }
  .sgn-card-print {
    position: fixed !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    margin: 0 !important;
    width: 85.6mm !important;
    height: 53.98mm !important;
    aspect-ratio: auto !important;
    box-shadow: none !important;
    border-radius: 3mm !important;
    overflow: hidden !important;
    page-break-inside: avoid !important;
    break-inside: avoid !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}
`;

export interface MembershipCardVisualProps {
  nameAr: string;
  nameNl?: string | null;
  cardNumber: string;
  /** نوع العضوية مترجَماً وجاهزاً للعرض (مؤسس / عادي / فخري / شرف). */
  membershipTypeLabel: string;
  /** تاريخ الانتهاء بصيغة YYYY-MM-DD بأرقام غربية. */
  expiryDate: string;
  /** رابط صورة رمز QR الكامل. */
  qrUrl: string;
  status: CardDisplayStatus;
  id?: string;
  className?: string;
}

const STATUS_BADGE_CLASSES: Record<CardDisplayStatus, string> = {
  active: "bg-emerald-400 text-emerald-950",
  suspended: "bg-amber-300 text-amber-950",
  expired: "bg-rose-400 text-rose-950",
};

export function MembershipCardVisual({
  nameAr,
  nameNl,
  cardNumber,
  membershipTypeLabel,
  expiryDate,
  qrUrl,
  status,
  id,
  className = "",
}: MembershipCardVisualProps) {
  const t = useTranslations("membershipCard");

  const StatusIcon =
    status === "active" ? CheckCircle2 : status === "suspended" ? AlertTriangle : XCircle;
  const statusLabel =
    status === "active"
      ? t("statusActive")
      : status === "suspended"
        ? t("statusSuspended")
        : t("statusExpired");

  return (
    <div
      id={id}
      dir="ltr"
      className={`sgn-card-print relative w-full aspect-[1.586/1] rounded-2xl bg-gradient-to-br from-[#1a5632] via-[#134025] to-[#0a2415] text-white p-4 sm:p-5 flex flex-col justify-between overflow-hidden shadow-xl border border-amber-400/40 ${className}`}
    >
      {/* خلفية زخرفية خفيفة */}
      <div className="pointer-events-none absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />
      <div className="pointer-events-none absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-emerald-400/10 blur-2xl" />

      {/* الأعلى: الشعار واسم الجالية + شارة الحالة */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="SGN"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#c8a84e] bg-white object-contain p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-black text-white truncate">{t("orgName")}</p>
            <p className="text-[9px] text-amber-300 font-mono tracking-wider">SGN SMART PASS</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black shrink-0 ${STATUS_BADGE_CLASSES[status]}`}
        >
          <StatusIcon className="w-3 h-3" />
          {statusLabel}
        </span>
      </div>

      {/* الوسط: اسم العضو + نوع العضوية + رمز QR */}
      <div className="relative z-10 flex items-center justify-between gap-3 my-auto pt-1">
        <div className="min-w-0 flex-1">
          <p className="text-base sm:text-lg font-black text-white leading-tight truncate">{nameAr}</p>
          {nameNl ? (
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-200 truncate">{nameNl}</p>
          ) : null}
          <p className="text-[10px] text-emerald-100/85 mt-1 font-bold">
            <span className="text-emerald-300/70 font-normal">{t("membershipType")}: </span>
            {membershipTypeLabel}
          </p>
        </div>
        <div className="shrink-0 bg-white p-1.5 rounded-xl shadow-md">
          <img
            src={qrUrl}
            alt={t("scanToVerify")}
            width={72}
            height={72}
            className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-md"
            style={{ imageRendering: "pixelated" }}
          />
        </div>
      </div>

      {/* الأسفل: رقم البطاقة + تاريخ الانتهاء */}
      <div className="relative z-10 flex items-end justify-between gap-3 border-t border-white/15 pt-2">
        <div className="min-w-0">
          <span className="block text-[8px] sm:text-[9px] text-emerald-300/75 font-bold uppercase">
            {t("cardNumber")}
          </span>
          <span className="block font-mono font-black text-xs sm:text-sm text-white tracking-wide truncate">
            {cardNumber}
          </span>
        </div>
        <div className="text-right shrink-0">
          <span className="block text-[8px] sm:text-[9px] text-emerald-300/75 font-bold uppercase">
            {t("validUntil")}
          </span>
          <span className="block font-mono font-bold text-xs sm:text-sm text-amber-300">
            {expiryDate}
          </span>
        </div>
      </div>

      {/* الشريط السفلي الملوّن */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400/70 via-emerald-300/70 to-amber-400/70" />
    </div>
  );
}
