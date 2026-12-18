"use client";

import { useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Copy,
  Maximize,
  FlipHorizontal,
} from "lucide-react";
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
  /** رابط صورة العضو الشخصية (اختياري). */
  photoUrl?: string | null;
  /** مدينة الإقامة (اختياري). */
  city?: string | null;
  /** رقم التسلسلي للبطاقة (يظهر على الوجه الخلفي). */
  serialNumber?: string | null;
  /** تاريخ الإصدار بصيغة YYYY-MM-DD بأرقام غربية (يظهر على الوجه الخلفي). */
  issueDate?: string | null;
}

const STATUS_BADGE_CLASSES: Record<CardDisplayStatus, string> = {
  active: "bg-emerald-400 text-emerald-950",
  suspended: "bg-amber-300 text-amber-950",
  expired: "bg-rose-400 text-rose-950",
};

const STATUS_LABELS: Record<CardDisplayStatus, string> = {
  active: "نشطة",
  suspended: "موقوفة",
  expired: "منتهية",
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1)).toUpperCase();
}

function formatExpiryMMYYYY(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return value;
  return `${m[2]}/${m[1]}`;
}

function formatIssueMMYYYY(value: string | null | undefined): string {
  if (!value) return "";
  const m = value.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return value;
  return `${m[2]}/${m[1]}`;
}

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
  photoUrl,
  city,
  serialNumber,
  issueDate,
}: MembershipCardVisualProps) {
  const t = useTranslations("membershipCard");
  const [flipped, setFlipped] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const StatusIcon =
    status === "active" ? CheckCircle2 : status === "suspended" ? AlertTriangle : XCircle;
  const statusLabel =
    status === "active"
      ? t("statusActive")
      : status === "suspended"
        ? t("statusSuspended")
        : t("statusExpired");

  const handleCopySerial = useCallback(() => {
    if (!serialNumber) return;
    navigator.clipboard.writeText(serialNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [serialNumber]);

  const handleCopyCardNumber = useCallback(() => {
    navigator.clipboard.writeText(cardNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [cardNumber]);

  const toggleFlip = useCallback(() => setFlipped((prev) => !prev), []);

  const openZoom = useCallback(() => setZoomOpen(true), []);
  const closeZoom = useCallback(() => setZoomOpen(false), []);

  return (
    <>
      {/* بطاقة العضوية ثنائية الوجه مع تأثير قلب ثلاثي الأبعاد */}
      <div
        id={id}
        className={`relative w-full max-w-xs aspect-[1.586/1] rounded-2xl shadow-2xl border border-slate-200 ${className}`}
        style={{ perspective: "1000px" }}
      >
        <div
          className={`relative w-full h-full rounded-2xl overflow-hidden transition-transform duration-700 ease-out transform-style-3d ${flipped ? "rotateY-180" : ""
            }`}
        >
          {/* ================= الوجه الأمامي ================= */}
          <div
            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden backface-visibility-hidden bg-gradient-to-br from-emerald-600 via-teal-700 to-teal-900 text-white shadow-xl relative"
          >
            {/* نمط هندسي شفاف خفيف */}
            <div
              className="pointer-events-none absolute inset-0 opacity-8 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:14px_14px]"
            />
            <div className="pointer-events-none absolute -bottom-12 -left-12 w-40 h-40 rounded-full bg-emerald-400/15 blur-3xl" />
            <div className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-teal-400/15 blur-3xl" />

            {/* خط ذهبي رفيع في الأعلى */}
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400/80 to-transparent mx-6" />

            {/* الرأس: الشعار واسم الجالية + شارة الحالة */}
            <div className="relative z-10 px-5 pt-5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt="SGN"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-amber-400/60 bg-white object-contain p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-black text-white leading-tight truncate">
                    {t("orgName")}
                  </p>
                  <p className="text-[8px] text-amber-200 font-mono tracking-wider uppercase">
                    SGN Smart Pass
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black shrink-0 backdrop-blur-sm bg-white/20 border border-white/30 ${STATUS_BADGE_CLASSES[status]}`}
              >
                <StatusIcon className="w-3 h-3" />
                {statusLabel}
              </span>
            </div>

            {/* الوسط: صورة العضو + الاسم + نوع العضوية + رقم البطاقة + المدينة + تاريخ الانتهاء + رمز QR صغير */}
            <div className="relative z-10 flex flex-col h-full px-5 pb-5 pt-3 gap-3">
              <div className="flex items-center justify-between gap-3 min-h-[40%]">
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                  <div className="relative shrink-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={nameAr}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-amber-400/60 object-cover shadow-lg"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-amber-400/60 bg-amber-500/20 flex items-center justify-center shadow-lg">
                        <span className="text-amber-100 font-black text-lg sm:text-xl">
                          {initialsFromName(nameAr)}
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="text-base sm:text-lg font-black text-white leading-tight mt-2.5 truncate">
                    {nameAr}
                  </p>
                  {nameNl ? (
                    <p className="text-[9px] sm:text-xs font-semibold text-emerald-200 truncate">
                      {nameNl}
                    </p>
                  ) : null}
                  <p className="text-[9px] text-emerald-100/85 mt-1.5 font-bold">
                    <span className="text-emerald-300/70 font-normal">
                      {t("membershipType")}:
                    </span>{" "}
                    {membershipTypeLabel}
                  </p>
                </div>
                <div className="shrink-0 bg-white p-1.5 rounded-xl shadow-md">
                  <img
                    src={qrUrl}
                    alt={t("scanToVerify")}
                    width={64}
                    height={64}
                    className="w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-md cursor-pointer hover:scale-105 transition-transform"
                    style={{ imageRendering: "pixelated" }}
                    onClick={openZoom}
                  />
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/20 pt-3">
                <div className="min-w-0 flex-1">
                  <span className="block text-[8px] sm:text-[9px] text-emerald-300/75 font-bold uppercase">
                    {t("cardNumber")}
                  </span>
                  <span className="block font-mono font-black text-xs sm:text-sm text-white tracking-wide truncate">
                    {cardNumber}
                  </span>
                </div>
                {city ? (
                  <div className="text-right shrink-0">
                    <span className="block text-[8px] sm:text-[9px] text-emerald-300/75 font-bold uppercase">
                      {t("residence")}
                    </span>
                    <span className="block font-mono font-bold text-xs sm:text-sm text-amber-300">
                      {city}
                    </span>
                  </div>
                ) : null}
                <div className="text-right shrink-0">
                  <span className="block text-[8px] sm:text-[9px] text-emerald-300/75 font-bold uppercase">
                    {t("validUntil")}
                  </span>
                  <span className="block font-mono font-bold text-xs sm:text-sm text-amber-300">
                    {formatExpiryMMYYYY(expiryDate)}
                  </span>
                </div>
              </div>
            </div>

            {/* الشريط السفلي الملوّن */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400/80 via-emerald-300/80 to-amber-400/80" />

            {/* زر القلب (flip) في الزاوية السفلية اليمنى */}
            <button
              type="button"
              onClick={toggleFlip}
              className="absolute z-20 bottom-4 right-4 w-8 h-8 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-white hover:bg-white/30 transition-colors"
              aria-label={t("flipCard")}
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* ================= الوجه الخلفي ================= */}
          <div
            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden backface-visibility-hidden bg-white text-slate-900 shadow-xl relative transform rotateY-180"
          >
            {/* رأس الوجه الخلفي */}
            <div className="relative z-10 px-5 pt-5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt="SGN"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-emerald-500/60 bg-white object-contain p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-black text-slate-900 leading-tight truncate">
                    {t("orgName")}
                  </p>
                  <p className="text-[8px] text-emerald-600 font-mono tracking-wider uppercase">
                    الوجه الخلفي
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black shrink-0 backdrop-blur-sm ${STATUS_BADGE_CLASSES[status]}`}
              >
                <StatusIcon className="w-3 h-3" />
                {statusLabel}
              </span>
            </div>

            {/* المحتوى: رمز QR كبير + رقم تسلسلي + تاريخ الإصدار + ملاحظة */}
            <div className="relative z-10 flex flex-col h-full px-5 pb-5 pt-3 gap-4">
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <div className="bg-white p-2 rounded-xl shadow-sm border border-slate-200">
                  <img
                    src={qrUrl}
                    alt={t("scanToVerify")}
                    width={160}
                    height={160}
                    className="w-32 h-32 sm:w-[160px] sm:h-[160px] rounded-lg cursor-pointer hover:scale-105 transition-transform"
                    style={{ imageRendering: "pixelated" }}
                    onClick={openZoom}
                  />
                </div>
                <button
                  type="button"
                  onClick={openZoom}
                  className="text-[10px] sm:text-xs font-bold text-emerald-600 hover:text-emerald-700 underline underline-offset-2"
                >
                  {t("zoomQr")}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 w-full">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="block text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                    {t("serialNumber")}
                  </span>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="block font-mono font-black text-sm text-slate-900 truncate">
                      {serialNumber || cardNumber}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySerial}
                      disabled={!serialNumber}
                      className="w-6 h-6 rounded bg-emerald-600 text-white text-[10px] font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-emerald-700 transition-colors flex items-center justify-center"
                      title={copied ? t("copied") : t("copySerial")}
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="block text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                    {t("issuedOn")}
                  </span>
                  <span className="block font-mono font-black text-sm text-slate-900 mt-1">
                    {formatIssueMMYYYY(issueDate)}
                  </span>
                </div>
              </div>

              <div className="mt-auto bg-emerald-50 rounded-xl p-3 border border-emerald-100">
                <p className="text-[10px] sm:text-xs text-emerald-800 font-medium leading-relaxed">
                  {t("cardNote")}
                </p>
              </div>
            </div>

            {/* زر القلب (flip) في الزاوية السفلية اليمنى */}
            <button
              type="button"
              onClick={toggleFlip}
              className="absolute z-20 bottom-4 right-4 w-8 h-8 rounded-full bg-emerald-600 backdrop-blur-md border border-emerald-400/30 flex items-center justify-center text-white hover:bg-emerald-700 transition-colors"
              aria-label={t("flipCard")}
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ================= نافذة تكبير رمز QR (Full-screen modal) ================= */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-white/95 backdrop-blur-sm flex items-center justify-center"
          onClick={closeZoom}
        >
          <div
            className="relative bg-white rounded-2xl shadow-2xl p-6 sm:p-8 max-w-md w-full mx-4 sm:mx-0 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeZoom}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors"
              aria-label={t("closeModal")}
            >
              <Maximize className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center justify-center gap-4">
              <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-200">
                <img
                  src={qrUrl}
                  alt={t("scanToVerify")}
                  width={240}
                  height={240}
                  className="w-48 h-48 sm:w-[240px] sm:h-[240px] rounded-lg"
                  style={{ imageRendering: "pixelated" }}
                />
              </div>
              <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                {t("memberNumber")}
              </p>
              <div className="flex items-center justify-center gap-2">
                <span className="font-mono font-black text-lg sm:text-xl text-slate-900 tracking-wide">
                  {cardNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCardNumber}
                  className="w-7 h-7 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 transition-colors flex items-center justify-center"
                  title={copied ? t("copied") : t("copyCardNumber")}
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[9px] sm:text-xs text-slate-400 text-center">
                {t("scanInstruction")}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
