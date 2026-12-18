"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Printer, Share2, CheckCircle2, CreditCard, ExternalLink } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { TopBar } from "@/components/home/top-bar";
import { SiteHeader } from "@/components/home/site-header";
import {
  MembershipCardVisual,
  MEMBERSHIP_CARD_PRINT_CSS,
} from "@/components/membership/membership-card-visual";
import {
  buildCardQrImageUrl,
  buildCardVerifyUrl,
  cardTypeMessageKey,
  computeCardDisplayStatus,
  formatCardDate,
} from "@/lib/card-display";
import { SITE_URL } from "@/lib/site";

interface PublicCardRecord {
  cardNumber: string;
  qrToken: string;
  issueDate: string;
  expiryDate: string;
  membershipType: string;
  cardStatus: string;
}

interface PublicMemberCardData {
  id: string;
  nameAr: string;
  nameNl?: string | null;
  avatar?: string | null;
  memberNumber?: number | null;
  originCity?: string | null;
  nlCity?: string | null;
  membershipCard?: PublicCardRecord | null;
}

type LoadState = "loading" | "error" | "no_card" | "ready";

export default function MembershipCardByIdPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("membershipCard");
  const locale = useLocale();
  const [data, setData] = useState<PublicMemberCardData | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;

    (async () => {
      try {
        const res = await fetch(`/api/member/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (!active) return;
        if (!res.ok) {
          setState("error");
          return;
        }
        const d: PublicMemberCardData | null = await res.json();
        if (!active) return;
        if (!d) {
          setState("error");
          return;
        }
        setData(d);
        setState(d.membershipCard ? "ready" : "no_card");
      } catch {
        if (active) setState("error");
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  const card = data?.membershipCard ?? null;
  const verifyCode = card ? card.qrToken || card.cardNumber : "";
  const verifyUrl = verifyCode ? buildCardVerifyUrl(SITE_URL, locale, verifyCode) : "";
  const qrUrl = verifyCode ? buildCardQrImageUrl(verifyCode, locale) : "";

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!url) return;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: t("cardTitle"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // المستخدم ألغى المشاركة أو المتصفح منع الوصول للحافظة
    }
  };

  return (
    <div dir="auto" className="min-h-screen bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white print:bg-white">
      <TopBar />
      <SiteHeader />

      <main className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <Link
            href={`/${locale}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-emerald-400 transition-colors"
          >
            <span>{t("backHome")}</span>
          </Link>
        </div>

        {state === "loading" && (
          <div className="flex flex-col justify-center items-center min-h-[50vh] gap-3">
            <Loader2 className="w-10 h-10 animate-spin text-emerald-400" />
            <p className="text-emerald-300 text-sm font-bold">{t("loading")}</p>
          </div>
        )}

        {state === "error" && (
          <div className="max-w-md mx-auto mt-10 bg-white/5 border border-white/10 rounded-3xl p-8 text-center space-y-3">
            <p className="text-lg font-bold text-slate-200">{t("notFound")}</p>
            <Link
              href={`/${locale}`}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold transition-colors"
            >
              {t("backHome")}
            </Link>
          </div>
        )}

        {state === "no_card" && (
          <div className="max-w-md mx-auto mt-10 bg-white/5 border border-white/10 rounded-3xl p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white/10 flex items-center justify-center text-emerald-300">
              <CreditCard className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-black text-white">{t("notIssuedTitle")}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{t("notIssuedDesc")}</p>
            <Link
              href={`/${locale}`}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold transition-colors"
            >
              {t("backHome")}
            </Link>
          </div>
        )}

        {state === "ready" && data && card && (
          <>
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold text-white mb-1">{t("pageTitle")}</h1>
              <p className="text-emerald-400 text-sm">{t("pageSubtitle")}</p>
            </div>

            <div className="max-w-[440px] mx-auto">
              <MembershipCardVisual
                nameAr={data.nameAr}
                nameNl={data.nameNl}
                cardNumber={card.cardNumber}
                membershipTypeLabel={t(cardTypeMessageKey(card.membershipType))}
                expiryDate={formatCardDate(card.expiryDate)}
                qrUrl={qrUrl}
                status={computeCardDisplayStatus(card.cardStatus, card.expiryDate)}
                photoUrl={data.avatar ?? null}
                city={data.nlCity ?? data.originCity ?? null}
                serialNumber={data.memberNumber ? String(data.memberNumber) : null}
                issueDate={formatCardDate(card.issueDate)}
              />
            </div>

            <dl className="max-w-[440px] mx-auto mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <dt className="text-slate-400 font-bold">{t("issuedOn")}</dt>
                <dd className="font-mono font-black text-white mt-0.5" dir="ltr">
                  {formatCardDate(card.issueDate)}
                </dd>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <dt className="text-slate-400 font-bold">{t("validUntil")}</dt>
                <dd className="font-mono font-black text-white mt-0.5" dir="ltr">
                  {formatCardDate(card.expiryDate)}
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-wrap gap-3 justify-center">
              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center gap-2 px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-xl text-sm font-bold transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t("printSavePdf")}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-emerald-900/50 cursor-pointer"
              >
                {copied ? <CheckCircle2 className="w-4 h-4 text-white" /> : <Share2 className="w-4 h-4" />}
                <span>{copied ? t("linkCopied") : t("shareBtn")}</span>
              </button>

              <Link
                href={`/${locale}/verify-card?code=${encodeURIComponent(verifyCode)}`}
                className="flex items-center gap-2 px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-xl text-sm font-bold transition-all"
              >
                <span>{t("verifyLinkBtn")}</span>
                <ExternalLink className="w-4 h-4" />
              </Link>
            </div>

            <div className="mt-6 max-w-lg mx-auto bg-white/5 border border-white/10 rounded-2xl p-4 text-center space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">{t("walletComingSoon")}</p>
              <Link
                href={`/${locale}/services/discounts`}
                className="inline-flex items-center gap-1.5 text-xs font-black text-white bg-amber-600 hover:bg-amber-500 px-4 py-2 rounded-xl transition-all"
              >
                <span>{t("discountsBtn")}</span>
              </Link>
            </div>

            <p className="text-center text-white/40 text-xs mt-6">{t("verifyNote")}</p>
          </>
        )}
      </main>

      {state === "ready" && <style>{MEMBERSHIP_CARD_PRINT_CSS}</style>}
    </div>
  );
}
