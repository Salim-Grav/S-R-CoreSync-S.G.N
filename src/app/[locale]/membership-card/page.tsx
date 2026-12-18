"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import {
  CreditCard,
  Loader2,
  Printer,
  ShieldCheck,
  ExternalLink,
  Link2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  LogIn,
  UserPlus,
} from "lucide-react";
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

type ViewState = "loading" | "unauthenticated" | "pending" | "no_card" | "ready" | "error";

interface MemberCardRecord {
  cardNumber: string;
  qrToken: string;
  issueDate: string;
  expiryDate: string;
  membershipType: string;
  cardStatus: string;
}

interface MyMember {
  id: string;
  nameAr: string;
  nameNl?: string | null;
  status?: string | null;
  avatar?: string | null;
  originCity?: string | null;
  nlCity?: string | null;
  memberNumber?: number | null;
  membershipCard?: MemberCardRecord | null;
}

export default function MembershipCardHubPage() {
  const t = useTranslations("membershipCard");
  const locale = useLocale();
  const [state, setState] = useState<ViewState>("loading");
  const [member, setMember] = useState<MyMember | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/member/me", { cache: "no-store" });
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          setState("unauthenticated");
          return;
        }
        if (!res.ok) {
          setState("error");
          return;
        }
        const data = await res.json();
        const m: MyMember | null = data?.member ?? null;
        if (!m) {
          setState("pending");
          return;
        }
        setMember(m);
        const approved = m.status === "accepted" || m.status === "active";
        if (!m.membershipCard) {
          setState(approved ? "no_card" : "pending");
          return;
        }
        setState("ready");
      } catch {
        if (active) setState("error");
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const card = member?.membershipCard ?? null;
  const verifyCode = card ? card.qrToken || card.cardNumber : "";
  const verifyUrl = verifyCode ? buildCardVerifyUrl(SITE_URL, locale, verifyCode) : "";
  const qrUrl = verifyCode ? buildCardQrImageUrl(verifyCode, locale) : "";

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  const handleCopyVerifyLink = async () => {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // المتصفح قد يمنع الوصول للحافظة — تجاهل بصمت
    }
  };

  const howSteps = [t("howStep1"), t("howStep2"), t("howStep3")];

  return (
    <div dir="auto" className="min-h-screen bg-slate-50 dark:bg-slate-950 print:bg-white">
      <TopBar />
      <SiteHeader />

      <main className="w-full max-w-[1840px] mx-auto px-4 py-10 sm:px-6 lg:px-10 xl:px-14 space-y-8">
        <div>
          <Link
            href={`/${locale}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            <span>{t("backHome")}</span>
          </Link>
        </div>

        {/* العنوان */}
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-4 py-1.5 rounded-full border border-emerald-500/20">
            <CreditCard className="w-3.5 h-3.5" />
            <span>{t("pageTitle")}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {t("pageTitle")}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm">{t("pageSubtitle")}</p>
        </div>

        {state === "loading" && (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
            <p className="text-sm font-bold">{t("loading")}</p>
          </div>
        )}

        {state !== "loading" && state !== "ready" && (
          <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-xl space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              {state === "unauthenticated" ? (
                <LogIn className="w-8 h-8" />
              ) : state === "pending" ? (
                <Clock className="w-8 h-8" />
              ) : state === "no_card" ? (
                <CreditCard className="w-8 h-8" />
              ) : (
                <AlertTriangle className="w-8 h-8" />
              )}
            </div>

            <h2 className="text-xl font-black text-slate-900 dark:text-white">
              {state === "unauthenticated"
                ? t("loginRequiredTitle")
                : state === "pending"
                  ? t("pendingTitle")
                  : state === "no_card"
                    ? t("noCardTitle")
                    : t("errorTitle")}
            </h2>

            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {state === "unauthenticated"
                ? t("loginRequiredDesc")
                : state === "pending"
                  ? t("pendingDesc")
                  : state === "no_card"
                    ? t("noCardDesc")
                    : t("errorDesc")}
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {state === "unauthenticated" ? (
                <>
                  <Link
                    href={`/${locale}/login`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-sm font-bold transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{t("loginBtn")}</span>
                  </Link>
                  <Link
                    href={`/${locale}/join`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{t("joinBtn")}</span>
                  </Link>
                </>
              ) : (
                <Link
                  href={`/${locale}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold transition-colors"
                >
                  <span>{t("backHome")}</span>
                </Link>
              )}
            </div>
          </div>
        )}

        {state === "ready" && member && card && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* البطاقة الرسمية الصادرة من قاعدة البيانات */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 sm:p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
              <MembershipCardVisual
                nameAr={member.nameAr}
                nameNl={member.nameNl}
                cardNumber={card.cardNumber}
                membershipTypeLabel={t(cardTypeMessageKey(card.membershipType))}
                expiryDate={formatCardDate(card.expiryDate)}
                qrUrl={qrUrl}
                status={computeCardDisplayStatus(card.cardStatus, card.expiryDate)}
                photoUrl={member.avatar ?? null}
                city={member.nlCity ?? member.originCity ?? null}
                serialNumber={member.memberNumber ? String(member.memberNumber) : null}
                issueDate={formatCardDate(card.issueDate)}
              />

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <dt className="text-slate-500 dark:text-slate-400 font-bold">{t("issuedOn")}</dt>
                  <dd className="font-mono font-black text-slate-900 dark:text-white mt-0.5" dir="ltr">
                    {formatCardDate(card.issueDate)}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <dt className="text-slate-500 dark:text-slate-400 font-bold">{t("validUntil")}</dt>
                  <dd className="font-mono font-black text-slate-900 dark:text-white mt-0.5" dir="ltr">
                    {formatCardDate(card.expiryDate)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t("printSavePdf")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyVerifyLink}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  {copied ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>{copied ? t("linkCopied") : t("verifyLinkBtn")}</span>
                </button>

                <Link
                  href={`/${locale}/services/discounts`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors"
                >
                  <span>{t("discountsBtn")}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t("walletComingSoon")}
              </p>
            </div>

            {/* معلومات الاستخدام */}
            <div className="lg:col-span-5 bg-emerald-50/70 dark:bg-emerald-950/30 p-6 rounded-3xl border border-emerald-200/60 dark:border-emerald-900/40 space-y-4">
              <h2 className="text-sm font-black text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>{t("howTitle")}</span>
              </h2>
              <ol className="space-y-3">
                {howSteps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <span
                      className="w-5 h-5 rounded-full bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 flex items-center justify-center shrink-0 font-black text-[10px] font-mono"
                      dir="ltr"
                    >
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/70 leading-relaxed pt-1 border-t border-emerald-200/60 dark:border-emerald-900/40">
                {t("verifyNote")}
              </p>
            </div>
          </div>
        )}
      </main>

      {state === "ready" && <style>{MEMBERSHIP_CARD_PRINT_CSS}</style>}
    </div>
  );
}