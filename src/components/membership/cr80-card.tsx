"use client";

import { Wifi } from "lucide-react";
import { SITE_URL } from "@/lib/site";

export interface Cr80CardData {
  memberId: string;
  cardNumber: string;
  qrToken: string;
  expiryDate: string;
  membershipType: string;
  cardStatus: "active" | "suspended" | "expired";
  nameAr: string;
  nameNl: string;
  city?: string;
  province?: string;
  avatar?: string | null;
}

export function buildNfcVerifyUrl(memberId: string): string {
  return `${SITE_URL}/verify/${encodeURIComponent(memberId)}`;
}

export function buildQrImageUrl(memberId: string, size = 220): string {
  const verifyUrl = buildNfcVerifyUrl(memberId);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(
    verifyUrl
  )}&margin=4&ecc=M`;
}

function getInitials(nameNl: string, nameAr: string): string {
  const latin = (nameNl || "").trim().split(/\s+/).filter(Boolean);
  if (latin.length >= 2) {
    return `${latin[0][0]}${latin[latin.length - 1][0]}`.toUpperCase();
  }
  if (latin.length === 1 && latin[0].length > 0) {
    return latin[0].slice(0, 2).toUpperCase();
  }
  return (nameAr || "SG").trim().slice(0, 2);
}

export function Cr80CardFront({
  card,
  statusLabel,
  cardNumberLabel,
  expiryLabel,
}: {
  card: Cr80CardData;
  statusLabel: string;
  cardNumberLabel: string;
  expiryLabel: string;
}) {
  const initials = getInitials(card.nameNl, card.nameAr);
  const statusColors =
    card.cardStatus === "active"
      ? "bg-emerald-400/20 text-emerald-200 border-emerald-300/40"
      : card.cardStatus === "suspended"
        ? "bg-amber-400/20 text-amber-200 border-amber-300/40"
        : "bg-rose-400/20 text-rose-200 border-rose-300/40";

  return (
    <div
      dir="rtl"
      className="cr80-face relative w-full aspect-[1.586/1] rounded-2xl bg-gradient-to-br from-[#0f3d23] via-[#1a5632] to-[#0a2616] text-white p-4 sm:p-5 flex flex-col justify-between overflow-hidden shadow-xl border border-[#c8a84e]/60"
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      {/* Subtle luxury gold accent */}
      <div className="pointer-events-none absolute -top-12 -left-12 w-40 h-40 rounded-full bg-[#c8a84e]/15 blur-2xl" />
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-[#c8a84e] via-amber-200 to-[#c8a84e]" />

      {/* Header: Logo + Community Name + Status + NFC */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="SGN"
            className="w-9 h-9 rounded-full border border-[#c8a84e] bg-white object-contain p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-black text-white truncate">
              الجالية السورية في هولندا {/* i18n-ignore */}
            </p>
            <p className="text-[9px] text-[#e2c77c] font-semibold truncate" dir="ltr">
              Syrische Gemeenschap in Nederland
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${statusColors}`}>
            {statusLabel}
          </span>
          <span
            title="NFC"
            className="w-6 h-6 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-[#e2c77c]"
          >
            <Wifi className="w-3.5 h-3.5 rotate-90" />
          </span>
        </div>
      </div>

      {/* Middle: Avatar/Initials + Full Name + Membership Type */}
      <div className="relative z-10 flex items-center gap-3.5 my-auto">
        <div className="w-14 h-14 rounded-full border-2 border-[#c8a84e] bg-emerald-950/80 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
          {card.avatar ? (
            <img src={card.avatar} alt={card.nameAr} className="w-full h-full object-cover" />
          ) : (
            <span className="text-base font-black text-[#e2c77c]">{initials}</span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm sm:text-base font-black text-white truncate">{card.nameAr}</p>
          <p className="text-[11px] font-semibold text-emerald-100/90 truncate" dir="ltr">
            {card.nameNl}
          </p>
          <div className="pt-1 flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#c8a84e] text-slate-950 text-[9px] font-black">
              {card.membershipType}
            </span>
            {card.city && (
              <span className="text-[10px] text-emerald-200/80 truncate">{card.city}</span>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Card Number & Expiry */}
      <div className="relative z-10 flex items-end justify-between border-t border-white/15 pt-2 text-[10px]">
        <div>
          <span className="text-emerald-200/75 block text-[8px]">{cardNumberLabel}</span>
          <span className="font-mono font-black text-xs sm:text-sm tracking-wider text-white" dir="ltr">
            {card.cardNumber}
          </span>
        </div>
        <div className="text-end">
          <span className="text-emerald-200/75 block text-[8px]">{expiryLabel}</span>
          <span className="font-mono font-bold text-xs text-white" dir="ltr">
            {card.expiryDate}
          </span>
        </div>
      </div>
    </div>
  );
}

export function Cr80CardBack({ card }: { card: Cr80CardData }) {
  const verifyUrl = buildNfcVerifyUrl(card.memberId);
  const qrSrc = buildQrImageUrl(card.memberId, 240);

  return (
    <div
      dir="ltr"
      className="cr80-face relative w-full aspect-[1.586/1] rounded-2xl bg-slate-50 text-slate-900 p-4 sm:p-5 flex flex-col justify-between overflow-hidden shadow-xl border border-[#c8a84e]/70"
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      {/* Top dark emerald bar */}
      <div className="flex items-center justify-between bg-[#0f3d23] text-white rounded-xl px-3.5 py-2">
        <span className="text-[10px] font-black tracking-wide uppercase">
          SGN DIGITAL VERIFICATION
        </span>
        <span className="text-[10px] font-mono font-bold text-[#e2c77c]">
          KvK: 96718943
        </span>
      </div>

      {/* Center: Full uncropped QR Code with generous white Quiet Zone */}
      <div className="flex items-center justify-center gap-4 my-auto">
        <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm shrink-0">
          <img
            src={qrSrc}
            alt="Verification QR"
            className="w-24 h-24 sm:w-28 sm:h-28 object-contain"
          />
        </div>
        <div className="min-w-0 space-y-1.5 text-left">
          <p className="text-[10px] font-black text-[#1a5632] uppercase tracking-wider">
            Partner &amp; Public Verify
          </p>
          <p className="text-[10px] font-mono font-bold text-slate-700 break-all leading-snug">
            {verifyUrl}
          </p>
          <p className="text-[9px] font-mono text-slate-500">
            ID: {card.cardNumber}
          </p>
        </div>
      </div>

      {/* Bottom strip */}
      <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-[9px] font-mono text-slate-500">
        <span>sy-nl.org</span>
        <span>KvK: 96718943 • ANBI</span>
      </div>
    </div>
  );
}

/**
 * Exports a crisp 300 DPI (1011 × 638 px) PNG of the CR80 front card for PVC/thermal printers.
 */
export async function exportCr80Card300Dpi(card: Cr80CardData): Promise<void> {
  const width = 1011;
  const height = 638;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#0f3d23");
  grad.addColorStop(0.55, "#1a5632");
  grad.addColorStop(1, "#0a2616");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Gold bottom bar
  ctx.fillStyle = "#c8a84e";
  ctx.fillRect(0, height - 14, width, 14);

  // Text
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText("Syrische Gemeenschap in Nederland (SGN)", 48, 86);

  ctx.fillStyle = "#e2c77c";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(card.membershipType, 48, 136);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 44px system-ui, sans-serif";
  ctx.fillText(card.nameNl || card.nameAr, 48, 290);

  ctx.fillStyle = "#d1fae5";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText(card.nameAr, 48, 345);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px monospace";
  ctx.fillText(card.cardNumber, 48, 560);

  ctx.fillStyle = "#e2c77c";
  ctx.font = "bold 30px monospace";
  ctx.fillText(`EXP: ${card.expiryDate}`, width - 310, 560);

  const link = document.createElement("a");
  link.download = `${card.cardNumber}-300dpi.png`;
  link.href = canvas.toDataURL("image/png", 1.0);
  link.click();
}
