"use client";

import { Link } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Facebook, Instagram, Youtube, Twitter } from "lucide-react";
import { TikTok } from "@/components/tiktok-icon";
import { useSession, signOut } from "next-auth/react";
import { useFeatureFlags } from "@/lib/use-feature-flags";

const socials = [
  { icon: Facebook, href: "https://www.facebook.com/DeSyrischeGemeenschapInNederland", name: "Facebook" },
  { icon: Instagram, href: "https://www.instagram.com/sgn_syria/", name: "Instagram" },
  { icon: Youtube, href: "https://www.youtube.com/@SY-NL", name: "YouTube" },
  { icon: Twitter, href: "https://x.com/SGN2098551", name: "Twitter" },
  { icon: TikTok, href: "https://www.tiktok.com/@sgn_syria", name: "TikTok" },
];

export function TopBar() {
  const t = useTranslations();
  const { data: session } = useSession();
  const { isVisible } = useFeatureFlags();
  return (
    <div className="bg-[#1a1a2e] text-white text-xs block">
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-0 min-h-9 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between overflow-x-auto">
        <div className="flex items-center gap-3">
          <span>{t("site.date")}</span>
          <span className="text-white/20">|</span>
          <div className="flex items-center gap-2">
            {socials.map(s => (
              <a 
                key={s.href} 
                href={s.href} 
                target="_blank" 
                rel="noopener noreferrer" 
                title={s.name} 
                aria-label={s.name} 
                className="hover:text-[#c8a84e] transition-colors"
              >
                <s.icon className="w-3.5 h-3.5" />
              </a>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          {isVisible("prayers") && (
            <Link href="/prayers" className="hover:text-[#c8a84e] transition-colors whitespace-nowrap">
              {t("nav.prayers")}
            </Link>
          )}
          {isVisible("emergency") && (
            <Link href="/emergency" className="bg-red-600/90 hover:bg-red-600 text-white font-bold px-2.5 py-0.5 rounded-full transition-colors text-[11px] flex items-center gap-1 shadow-sm">
              <span>🚨</span>
              <span>SOS</span>
            </Link>
          )}
          <Link href="/about" className="hover:text-[#c8a84e] transition-colors">{t("topbar.about")}</Link>
          <Link href="/regulations" className="hover:text-[#c8a84e] transition-colors">{t("topbar.regulations")}</Link>
          <Link href="/volunteer" className="hover:text-[#c8a84e] transition-colors">{t("nav.volunteer")}</Link>
          <Link href="/contact" className="hover:text-[#c8a84e] transition-colors">{t("topbar.contact")}</Link>
          {isVisible("solidarity") && (
            <Link href="/donate" className="hover:text-[#c8a84e] transition-colors">{t("nav.donate")}</Link>
          )}
          <span className="text-white/20 mr-1">|</span>
          {session ? (
            <>
              <Link href="/messages" className="hover:text-[#c8a84e] transition-colors">{t("chat.title")}</Link>
              <button onClick={() => signOut({ callbackUrl: "/login" })} className="hover:text-[#c8a84e] transition-colors cursor-pointer">
                {t("auth.logout")}
              </button>
            </>
          ) : (
            <Link href="/login" className="hover:text-[#c8a84e] transition-colors">{t("topbar.login")}</Link>
          )}
        </div>
      </div>
    </div>
  );
}
