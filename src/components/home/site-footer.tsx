"use client";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/routing";
import { FreeSyrianFlag, DutchFlag } from "@/components/flags";
import { SgnLogo } from "@/components/sgn-logo";
import { Facebook, Instagram, Youtube, Twitter, Mail, MessageCircle, MapPin } from "lucide-react";
import { TikTok } from "@/components/tiktok-icon";
import { useTranslations, useLocale } from "next-intl";
import { useFeatureFlags } from "@/lib/use-feature-flags";

const socials = [
  { icon: TikTok, name: "TikTok", href: "https://www.tiktok.com/@sgn_syria" },
  { icon: Twitter, name: "Twitter", href: "https://x.com/SGN2098551" },
  { icon: Youtube, name: "YouTube", href: "https://www.youtube.com/@SY-NL" },
  { icon: Instagram, name: "Instagram", href: "https://www.instagram.com/sgn_syria/" },
  { icon: Facebook, name: "Facebook", href: "https://www.facebook.com/DeSyrischeGemeenschapInNederland" },
];

export function SiteFooter() {
  const pathname = usePathname();
  const t = useTranslations("footer");
  const tNav = useTranslations("nav");
  const tLegal = useTranslations("legal");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [copied, setCopied] = useState(false);
  const { isVisible: isFeatureVisible } = useFeatureFlags();

  // يجب أن تُستدعى كل الـhooks قبل أي return مبكر، وإلا تغيّر عددها بين الصفحات
  // (مثلاً الانتقال من /dashboard إلى الصفحة الرئيسية) وينشأ خطأ React.
  if (pathname && pathname.includes("/dashboard")) {
    return null;
  }

  const handleCopy = () => {
    navigator.clipboard.writeText("NL90 ABNA 0148 7498 95");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <footer className="bg-[#0B132B] text-white pt-16 pb-8 border-t-2 border-[#CCAA00] print:hidden" dir={isRtl ? "rtl" : "ltr"}>
      <div className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-8 mb-12">

          <div className="bg-[#1C2541] p-6 rounded-2xl border border-gray-800 shadow-sm flex flex-col justify-between items-center text-center">
            <div className="w-full flex flex-col items-center">
              <div className="flex flex-col items-center mb-4">
                <SgnLogo size={64} className="mb-3" />
                <div className="flex items-center gap-2 justify-center">
                  <FreeSyrianFlag className="w-[28px] h-[18px] flex-shrink-0 transition-transform hover:scale-105" />
                  <h3 className="font-bold text-sm text-white tracking-wide">{t("aboutTitle")}</h3>
                  <DutchFlag className="w-[28px] h-[18px] flex-shrink-0 transition-transform hover:scale-105" />
                </div>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed text-center">
                {t("aboutDesc")}
              </p>
              
              <div className="flex items-center justify-center gap-3 mt-4" dir="ltr">
                {socials.map((s, idx) => (
                  <a
                    key={idx}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={s.name}
                    aria-label={s.name}
                    className="w-8 h-8 rounded-full bg-[#0B132B]/60 hover:bg-[#CCAA00] text-gray-300 hover:text-black flex items-center justify-center transition-all duration-300 border border-gray-800 hover:border-[#CCAA00] hover:scale-110 shadow-sm"
                  >
                    <s.icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            </div>
            <div className="pt-4 border-t border-gray-800 mt-4 w-full flex justify-center text-xs text-gray-400">
              <span className="flex items-center gap-1 font-mono hover:text-[#CCAA00] transition-colors">
                <a href="https://www.sy-nl.org" target="_blank" rel="noopener noreferrer">www.sy-nl.org</a>
              </span>
            </div>
          </div>

          <div className="bg-[#1C2541] p-6 rounded-2xl border border-gray-800 shadow-sm flex flex-col justify-between items-center text-center">
            <div className="w-full flex flex-col items-center">
              <h4 className="text-[#CCAA00] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 mb-4 w-full">
                <span className="w-1.5 h-3 bg-[#CCAA00] rounded-sm"></span>
                {t("legalTitle")}
              </h4>
              <div className="space-y-2.5 text-xs w-full">
                <div className="flex flex-col items-center bg-[#0B132B] p-3 rounded-xl border border-gray-900/60">
                  <span className="text-gray-400 mb-1 text-[11px]">{t("kvkLabel")}</span>
                  <span className="font-mono text-[#CCAA00] font-bold text-sm">96718943</span>
                </div>
                <div className="flex flex-col items-center bg-[#0B132B] p-3 rounded-xl border border-gray-900/60">
                  <span className="text-gray-400 mb-1 text-[11px]">{t("rsinLabel")}</span>
                  <span className="font-mono text-gray-300 text-sm">867730286</span>
                </div>
                <div className="flex flex-col items-center bg-[#0B132B] p-3 rounded-xl border border-gray-900/60">
                  <span className="text-gray-400 mb-1 text-[11px]">{t("statusLabel")}</span>
                  <span className="text-emerald-400 font-bold">{t("statusValue")}</span>
                </div>
              </div>
            </div>
            <div className="pt-4 border-t border-gray-800 mt-4 w-full flex justify-center text-xs text-gray-400">
              <span className="text-gray-500 text-[10px]">{t("auditLabel")}</span>
            </div>
          </div>

          <div className="bg-[#1C2541] p-6 rounded-2xl border border-gray-800 shadow-sm flex flex-col justify-between items-center text-center">
            <div className="w-full flex flex-col items-center">
              <h4 className="text-[#CCAA00] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 mb-4 w-full">
                <span className="w-1.5 h-3 bg-[#CCAA00] rounded-sm"></span>
                {t("bankTitle")}
              </h4>
              <p className="text-[11px] text-gray-400 leading-relaxed text-center mb-4">
                {t("bankDesc")}
              </p>
              <div className="bg-[#0B132B] p-3 rounded-xl border border-gray-900/60 w-full space-y-1">
                <span className="text-[10px] text-gray-500 block uppercase font-mono text-center">Official Bank Account (IBAN)</span>
                <span className="text-[#CCAA00] font-mono font-bold text-sm block tracking-wider text-center py-1">
                  NL90 ABNA 0148 7498 95
                </span>
                <div className="flex gap-2 mt-2 w-full">
                  {isFeatureVisible("solidarity") && (
                    <Link
                      href="/donate"
                      className="flex-1 bg-[#CCAA00] hover:bg-yellow-500 text-black font-bold py-1.5 px-2 rounded-lg text-center text-[10px] transition-all duration-300 flex items-center justify-center gap-1 hover:scale-[1.03]"
                    >
                      <span>❤️</span> {t("donateNow")}
                    </Link>
                  )}
                  <button
                    onClick={handleCopy}
                    className="flex-1 bg-[#1C2541] hover:bg-gray-800 text-gray-200 border border-gray-700 py-1.5 px-2 rounded-lg text-center text-[10px] transition-all duration-300 flex items-center justify-center gap-1 cursor-pointer hover:scale-[1.03]"
                  >
                    {copied ? (
                      <>
                        <span>✓</span> {t("copied")}
                      </>
                    ) : (
                      <>
                        <span>📋</span> {t("copyAccount")}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
            <div className="pt-4 border-t border-gray-800 mt-4 w-full flex justify-center text-xs text-gray-400">
              <span className="text-gray-500 text-[10px]">{t("taxFreeLabel")}</span>
            </div>
          </div>

          <div className="bg-[#1C2541] p-6 rounded-2xl border border-gray-800 shadow-sm flex flex-col justify-between items-center text-center">
            <div className="w-full flex flex-col items-center">
              <h4 className="text-[#CCAA00] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 mb-4 w-full">
                <span className="w-1.5 h-3 bg-[#CCAA00] rounded-sm"></span>
                {t("contactTitle")}
              </h4>
              <ul className="space-y-2.5 text-xs text-gray-300 w-full flex flex-col items-center">
                <li className="flex items-center justify-between gap-3 bg-[#0B132B] hover:bg-black/40 py-2.5 px-4 rounded-xl border border-gray-800/80 hover:border-[#CCAA00]/40 w-full transition-all duration-300 group shadow-sm">
                  <a href="mailto:info@sy-nl.com" className="font-mono text-xs text-gray-300 hover:text-white transition-colors truncate">
                    info@sy-nl.com
                  </a>
                  <div className="w-8 h-8 rounded-lg bg-[#1C2541] border border-gray-800 flex items-center justify-center text-[#CCAA00] group-hover:bg-[#CCAA00] group-hover:text-black group-hover:rotate-6 transition-all duration-300 flex-shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                </li>
                <li className="flex items-center justify-between gap-3 bg-[#0B132B] hover:bg-black/40 py-2.5 px-4 rounded-xl border border-gray-800/80 hover:border-[#CCAA00]/40 w-full transition-all duration-300 group shadow-sm">
                  <a href="https://wa.me/31624798887" target="_blank" rel="noopener noreferrer" dir="ltr" className="font-mono text-xs text-gray-300 hover:text-white transition-colors">
                    +31 6 24 79 88 87
                  </a>
                  <div className="w-8 h-8 rounded-lg bg-[#1C2541] border border-gray-800 flex items-center justify-center text-[#CCAA00] group-hover:bg-[#25D366] group-hover:text-white group-hover:rotate-6 transition-all duration-300 flex-shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                </li>
                <li className="flex flex-col items-center justify-center gap-2.5 bg-[#0B132B] hover:bg-black/40 py-3.5 px-4 rounded-xl border border-gray-800/80 hover:border-[#CCAA00]/40 w-full text-center transition-all duration-300 group shadow-sm">
                  <div className="w-8 h-8 rounded-lg bg-[#1C2541] border border-gray-800 flex items-center justify-center text-[#CCAA00] group-hover:bg-[#CCAA00] group-hover:text-black group-hover:-translate-y-1 transition-all duration-300 flex-shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <a href="https://www.google.com/maps/place/Laan+van+Meerdervoort+53-D,+2517+AE+Den+Haag" target="_blank" rel="noopener noreferrer" dir="ltr" className="text-xs text-gray-300 hover:text-white transition-colors leading-relaxed font-sans font-medium hover:underline decoration-dotted decoration-[#CCAA00]/60 underline-offset-4">
                    Laan van Meerdervoort 53-D<br />
                    <span className="text-[10px] text-gray-400 font-mono">2517 AE Den Haag</span>
                  </a>
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-gray-800 text-center text-[10px] w-full">
              {isFeatureVisible("emergency") && (
                <Link href="/emergency" className="bg-red-950/60 hover:bg-red-900 text-red-200 py-1.5 rounded-lg transition-colors border border-red-800/40 font-bold">{tNav("emergency") || "طوارئ SOS"}</Link>
              )}
              {isFeatureVisible("prayers") && (
                <Link href="/prayers" className="bg-[#0B132B] hover:bg-black py-1.5 rounded-lg text-[#CCAA00] transition-colors border border-gray-900/40">{tNav("prayers") || "مواقيت الصلاة"}</Link>
              )}
              <Link href="/about" className="bg-[#0B132B] hover:bg-black py-1.5 rounded-lg text-gray-300 transition-colors border border-gray-900/40">{tNav("about")}</Link>
              <Link href="/regulations" className="bg-[#0B132B] hover:bg-black py-1.5 rounded-lg text-gray-300 transition-colors border border-gray-900/40">{tNav("regulations")}</Link>
              <Link href="/volunteer" className="bg-[#0B132B] hover:bg-black py-1.5 rounded-lg text-gray-300 transition-colors border border-gray-900/40">{tNav("volunteer")}</Link>
              <Link href="/contact" className="bg-[#0B132B] hover:bg-black py-1.5 rounded-lg text-gray-300 transition-colors border border-gray-900/40">{tNav("contact")}</Link>
            </div>
          </div>

        </div>

        <div className="border-t border-gray-800 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-gray-500">
          <p>© {new Date().getFullYear()} {t("copyright")}</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            <span className="text-gray-400 font-light">{t("approvedStatute")}</span>
            <Link href="/privacy" className="text-gray-400 hover:text-[#CCAA00] transition-colors">{tLegal("privacyShort")}</Link>
            <Link href="/terms" className="text-gray-400 hover:text-[#CCAA00] transition-colors">{tLegal("termsShort")}</Link>
            <a
              href="https://sr-coresync.com/?utm_source=sgn_platform&utm_medium=footer"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12px] text-gray-300 hover:text-[#CCAA00] transition-colors font-medium"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" aria-hidden="true" />
              <span>{t("engineeredBy")}</span>
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
}

