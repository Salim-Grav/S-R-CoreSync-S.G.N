"use client";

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
      <div className="relative overflow-hidden rounded-3xl border border-[#c8a84e]/25 bg-[#070b09] shadow-xl">
        {/* خلفية معمارية سينمائية بحركة تقريب بطيئة */}
        <div
          className="absolute inset-0 bg-cover bg-center animate-hero-zoom pointer-events-none"
          style={{ backgroundImage: "url('/hero-damascus.jpg')" }}
        />
        <div
          className={`absolute inset-0 pointer-events-none ${
            isRtl
              ? "bg-gradient-to-l from-[#070b09]/92 via-[#070b09]/72 to-[#070b09]/40"
              : "bg-gradient-to-r from-[#070b09]/92 via-[#070b09]/72 to-[#070b09]/40"
          }`}
        />
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-16 w-72 h-72 rounded-full bg-[#c8a84e]/15 blur-3xl pointer-events-none" />

        <div className="relative p-6 sm:p-10 lg:p-14 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="hero-anim-line hero-anim-d1 inline-flex items-center gap-2 bg-[#c8a84e]/15 border border-[#c8a84e]/40 text-[#f3e4b2] text-xs font-black px-3.5 py-1.5 rounded-full backdrop-blur-sm">
              <HeartHandshake className="w-3.5 h-3.5 text-[#c8a84e]" />
              <span>{t("institutional.badge")}</span>
            </div>

            <h1 className="hero-anim-line hero-anim-d2 text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-tight drop-shadow-sm">
              {t("institutional.title")}
            </h1>

            <p className="hero-anim-line hero-anim-d3 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl">
              {t("institutional.mission")}
            </p>

            <div className="hero-anim-line hero-anim-d4 flex flex-col sm:flex-row gap-3 pt-2 w-full sm:w-auto">
              {/* Primary CTA: Join Community (auth-gated) */}
              <button
                onClick={handleJoinClick}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-[#1a5632] hover:bg-[#144427] text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/40 transition-all hover:-translate-y-0.5"
              >
                <LogIn className="w-4 h-4" />
                <span>{t("institutional.joinCommunity")}</span>
              </button>
              {/* Secondary CTA: Volunteer (auth-gated, outlined gold) */}
              <button
                onClick={handleVolunteerClick}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 border border-[#c8a84e]/55 bg-[#070b09]/40 backdrop-blur-sm text-[#f3e4b2] text-sm font-bold rounded-xl hover:bg-[#c8a84e]/15 transition-all hover:-translate-y-0.5"
              >
                <HeartHandshake className="w-4 h-4 text-[#c8a84e]" />
                <span>{t("institutional.volunteerWithUs")}</span>
              </button>
              {/* Demoted: About Us (ghost/link) */}
              <Link
                href="/about"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3 py-2 text-slate-200/85 text-sm font-medium hover:text-[#f3e4b2] transition-colors"
              >
                <span>{t("institutional.aboutUs")}</span>
                {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
              </Link>
              {/* Demoted: Contact Us (ghost/link) */}
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3 py-2 text-slate-200/85 text-sm font-medium hover:text-[#f3e4b2] transition-colors"
              >
                <span>{t("institutional.contactUs")}</span>
              </Link>
            </div>
          </div>

          <div className="hero-anim-line hero-anim-d4 lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="flex items-start gap-3 bg-black/35 backdrop-blur-md rounded-2xl border border-[#c8a84e]/25 p-4 hover:border-[#c8a84e]/55 transition-colors">
              <span className="w-10 h-10 rounded-xl bg-[#c8a84e]/15 text-[#c8a84e] flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black text-white break-words">{t("institutional.goalsTitle")}</h3>
                <p className="text-xs text-slate-200/85 mt-1 leading-relaxed break-words">{t("institutional.goalsText")}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-black/35 backdrop-blur-md rounded-2xl border border-[#c8a84e]/25 p-4 hover:border-[#c8a84e]/55 transition-colors">
              <span className="w-10 h-10 rounded-xl bg-[#c8a84e]/15 text-[#c8a84e] flex items-center justify-center shrink-0">
                <Users2 className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black text-white break-words">{t("institutional.presenceTitle")}</h3>
                <p className="text-xs text-slate-200/85 mt-1 leading-relaxed break-words">{t("institutional.presenceText")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

