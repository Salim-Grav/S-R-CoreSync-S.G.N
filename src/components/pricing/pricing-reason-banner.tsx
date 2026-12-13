"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Lock } from "lucide-react";

export function PricingReasonBanner() {
  const searchParams = useSearchParams();
  const locale = useLocale() as "ar" | "en" | "nl";
  const tsq = useTranslations("serviceQuota");
  const te = useTranslations("errors");

  const reason = searchParams.get("reason");
  if (!reason) return null;

  const isGuest = reason === "not_logged_in" || reason === "invalid_user";
  const isExpired = reason === "expired";

  return (
    <div className="rounded-3xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-black text-amber-950 dark:text-amber-100">
            {isGuest
              ? tsq("signInRequired")
              : isExpired
              ? tsq("expiredTitle")
              : tsq("limitReachedTitle")}
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            {isGuest
              ? tsq("registerFree")
              : isExpired
              ? te("membershipExpired")
              : tsq("limitReachedDesc")}
          </p>
        </div>
      </div>

      {isGuest && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={`/${locale}/signup`}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors"
          >
            {tsq("registerFree")}
          </Link>
        </div>
      )}
    </div>
  );
}
