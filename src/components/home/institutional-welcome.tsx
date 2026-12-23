"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { HeartHandshake, Target, Users2, ArrowLeft, ArrowRight, LogIn } from "lucide-react";

/**
 * بطاقة ترحيب مؤسسية — تعرّف برسالة SGN وأهدافها بشكل رصين.
 */
export function InstitutionalWelcome() {
  const t = useTranslations("home");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const router = useRouter();
  const { data: session } = useSession();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isLoggedIn = !!session?.user;

  const handleJoinClick = () => {
    if (isLoggedIn) {
      router.push(`/${locale}/join`);
    } else {
      router.push(`/login?callbackUrl=/${locale}/join`);
    }
  };

  const handleVolunteerClick = () => {
    if (isLoggedIn) {
      router.push(`/${locale}/volunteer`);
    } else {
      router.push(`/login?callbackUrl=/${locale}/volunteer`);
    }
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 pt-8 pb-2"
    >
      <div className="relative overflow-hidden rounded-3xl border border-[#1a5632]/15 dark:border-[#c8a84e]/20 bg-gradient-to-br from-white via-emerald-50/50 to-emerald-100/60 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 shadow-sm">
        {/* زخرفة خفيفة */}
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-16 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

        <div className="relative p-6 sm:p-9 lg:p-12 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 bg-[#1a5632] dark:bg-[#c8a84e] text-white dark:text-[#1a1a2e] text-xs font-black px-3.5 py-1.5 rounded-full">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>{t("institutional.badge")}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#1a5632] dark:text-white leading-tight">
              {t("institutional.title")}
            </h1>

            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t("institutional.mission")}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-1 w-full sm:w-auto">
              {/* Primary CTA: Join Community (auth-gated) */}
              <button
                onClick={handleJoinClick}
                disabled={!mounted}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-[#1a5632] hover:bg-[#0f3d23] text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <LogIn className="w-4 h-4" />
                <span>{t("institutional.joinCommunity")}</span>
              </button>
              {/* Secondary CTA: Volunteer (auth-gated, outlined) */}
              <button
                onClick={handleVolunteerClick}
                disabled={!mounted}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 border border-[#1a5632]/30 dark:border-[#c8a84e]/40 text-[#1a5632] dark:text-[#c8a84e] text-sm font-bold rounded-xl hover:bg-[#1a5632]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>{t("institutional.volunteerWithUs")}</span>
              </button>
              {/* Demoted: About Us (ghost/link) */}
              <Link
                href="/about"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3 py-2 text-slate-600 dark:text-slate-400 text-sm font-medium hover:text-[#1a5632] dark:hover:text-[#c8a84e] transition-colors"
              >
                <span>{t("institutional.aboutUs")}</span>
                {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
              </Link>
              {/* Demoted: Contact Us (ghost/link) */}
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3 py-2 text-slate-600 dark:text-slate-400 text-sm font-medium hover:text-[#1a5632] dark:hover:text-[#c8a84e] transition-colors"
              >
                <span>{t("institutional.contactUs")}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="flex items-start gap-3 bg-white/70 dark:bg-slate-800/40 backdrop-blur-sm rounded-2xl border border-[#1a5632]/10 dark:border-slate-700/60 p-4">
              <span className="w-10 h-10 rounded-xl bg-[#1a5632]/10 dark:bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#c8a84e] flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">{t("institutional.goalsTitle")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{t("institutional.goalsText")}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-white/70 dark:bg-slate-800/40 backdrop-blur-sm rounded-2xl border border-[#1a5632]/10 dark:border-slate-700/60 p-4">
              <span className="w-10 h-10 rounded-xl bg-[#1a5632]/10 dark:bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#c8a84e] flex items-center justify-center shrink-0">
                <Users2 className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">{t("institutional.presenceTitle")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{t("institutional.presenceText")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
