import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { Clock, ArrowRight, Home, Sparkles } from "lucide-react";
import { TopBar } from "@/components/home/top-bar";
import { SiteHeader } from "@/components/home/site-header";
import { isFeatureEnabled, isFeatureVisible } from "@/lib/feature-flags";

export async function ServiceDisabledNotice({
  locale,
}: {
  locale: string;
  featureKey?: string;
}) {
  const t = await getTranslations({ locale, namespace: "featureFlags" });
  const isRtl = locale === "ar";
  // زر «استعراض الخدمات» يظهر فقط عند تفعيل المفتاح الرئيسي لقائمة الخدمات (services_mega_menu)
  const showServicesHub = await isFeatureVisible("services_mega_menu");

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <TopBar />
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 sm:p-10 text-center shadow-xl space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Clock className="w-8 h-8" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-[#c8a84e]" />
            <span>{t("comingSoonBadge")}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {t("disabledTitle")}
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t("disabledDescription")}
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {showServicesHub && (
              <Link
                href="/services"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
                <span>{t("viewActiveServices")}</span>
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>{t("backHome")}</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export async function FeaturePageGate({
  locale,
  featureKey,
  children,
}: {
  locale: string;
  featureKey: string;
  children: ReactNode;
}) {
  if (!(await isFeatureEnabled(featureKey))) {
    return <ServiceDisabledNotice locale={locale} featureKey={featureKey} />;
  }
  return <>{children}</>;
}
