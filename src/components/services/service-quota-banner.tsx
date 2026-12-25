"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Crown, Lock, ShieldCheck, Sparkles, X } from "lucide-react";
import { formatLocalizedDigits } from "@/lib/language-guard";

export interface ClientQuotaSnapshot {
  membershipType: "free_trial" | "active_member" | "expired";
  unlimited: boolean;
  allowed: boolean;
  freeUsesLimit: number;
  freeUsesUsed: number;
  freeUsesRemaining: number;
  membershipExpiresAt: string | null;
  reason: "FREE_LIMIT_REACHED" | "MEMBERSHIP_EXPIRED" | null;
}

export function useServiceQuota(serviceSlug: string) {
  const [quota, setQuota] = useState<ClientQuotaSnapshot | null>(null);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const refreshQuota = useCallback(async () => {
    try {
      const res = await fetch("/api/services/usage", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        setQuota(null);
        return null;
      }
      if (res.ok) {
        const data = await res.json();
        setAuthenticated(true);
        setQuota(data?.quota ?? null);
        return (data?.quota as ClientQuotaSnapshot) ?? null;
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
    return null;
  }, []);

  useEffect(() => {
    void refreshQuota();
  }, [refreshQuota]);

  const consumeUse = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/services/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceSlug, consume: true }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        setShowUpgradeModal(true);
        return false;
      }
      const data = await res.json().catch(() => ({}));
      if (data?.quota) {
        setAuthenticated(true);
        setQuota(data.quota);
      }
      if (res.status === 402 || !res.ok) {
        setShowUpgradeModal(true);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }, [serviceSlug]);

  const syncFromApiResult = useCallback((status: number, data: any) => {
    if (status === 401) {
      setAuthenticated(false);
      setShowUpgradeModal(true);
      return;
    }
    if (data?.quota) {
      setAuthenticated(true);
      setQuota(data.quota);
    }
    if (status === 402) {
      setShowUpgradeModal(true);
    }
  }, []);

  return {
    quota,
    authenticated,
    loading,
    showUpgradeModal,
    setShowUpgradeModal,
    refreshQuota,
    consumeUse,
    syncFromApiResult,
  };
}

interface BannerProps {
  quota: ClientQuotaSnapshot | null;
  authenticated: boolean | null;
  showUpgradeModal: boolean;
  onCloseModal: () => void;
  onOpenModal: () => void;
  hideBadge?: boolean;
}

export function ServiceQuotaBanner({
  quota,
  authenticated,
  showUpgradeModal,
  onCloseModal,
  onOpenModal,
  hideBadge = false,
}: BannerProps) {
  const t = useTranslations("serviceQuota");
  const locale = useLocale() as "ar" | "en" | "nl";
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";

  const remainingText = formatLocalizedDigits(quota?.freeUsesRemaining ?? 0, locale);
  const expiryText = quota?.membershipExpiresAt
    ? formatLocalizedDigits(
      new Date(quota.membershipExpiresAt).toLocaleDateString(
        isAr ? "ar-EG-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-GB"
      ),
      locale
    )
    : null;

  return (
    <>
      {!hideBadge && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {authenticated === false ? (
            <Link
              href={`/${locale}/login`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t("signInRequired")}</span>
            </Link>
          ) : quota?.unlimited ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <ShieldCheck className="w-4 h-4" />
              <span>{t("badgeActiveMember")}</span>
              {expiryText && (
                <span className="opacity-80 font-semibold">
                  ({t("expiresAtLabel")}: {expiryText})
                </span>
              )}
            </div>
          ) : quota?.membershipType === "expired" ? (
            <div className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-rose-600 text-white">
                <Crown className="w-3.5 h-3.5" />
                {t("badgeExpired")}
              </span>
              <Link
                href={`/${locale}/pricing`}
                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
              >
                <Crown className="w-3.5 h-3.5" />
                {t("upgradeNow")}
              </Link>
            </div>
          ) : quota ? (
            <>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t("remainingLabel")}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black text-white ${quota.freeUsesRemaining > 0 ? "bg-emerald-600" : "bg-rose-600"
                  }`}
              >
                {remainingText} {t("usesUnit")}
              </span>
              {quota.freeUsesRemaining <= 1 && (
                <button
                  type="button"
                  onClick={onOpenModal}
                  className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  {t("upgradeNow")}
                </button>
              )}
            </>
          ) : null}
        </div>
      )}

      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            dir={dir}
            className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-center space-y-4 relative"
          >
            <button
              type="button"
              onClick={onCloseModal}
              aria-label={t("close")}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer ms-auto"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
              {authenticated === false ? <Lock className="w-7 h-7" /> : <Sparkles className="w-7 h-7" />}
            </div>

            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {authenticated === false
                ? t("signInRequired")
                : quota?.membershipType === "expired"
                  ? t("expiredTitle")
                  : t("limitReachedTitle")}
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {authenticated === false ? t("signInRequired") : t("limitReachedDesc")}
            </p>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Link
                href={authenticated === false ? `/${locale}/login` : `/${locale}/pricing`}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-all flex items-center justify-center gap-2 shadow-md"
              >
                <Crown className="w-4 h-4" />
                <span>{authenticated === false ? t("signInRequired") : t("upgradeNow")}</span>
              </Link>
              <button
                type="button"
                onClick={onCloseModal}
                className="py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
