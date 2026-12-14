"use client";

import { useState, useRef, useEffect } from "react";
import { SgnLogo } from "@/components/sgn-logo";
import { Link } from "@/i18n/routing";
import { useTranslations, useLocale } from "next-intl";
import {
  Menu,
  X,
  ChevronDown,
  Briefcase,
  Users,
  CreditCard,
  Sparkles,
  FileText,
  Tag,
  Crown,
  MapPin,
  QrCode,
  GraduationCap,
  HeartHandshake,
  Calculator,
  Scale,
  ShoppingBag,
  Coins,
  TrendingDown,
  ChefHat,
  Truck,
  Award,
  ShieldAlert,
  Moon,
} from "lucide-react";
import LanguageSwitcher from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { useSession, signOut } from "next-auth/react";
import { FreeSyrianFlag, DutchFlag } from "@/components/flags";
import { useFeatureFlags } from "@/lib/use-feature-flags";

/**
 * عناصر التنقل الرئيسية.
 * `priority: true` تظهر دائماً على الشاشات الكبيرة (lg)،
 * والباقي يظهر من xl فما فوق فقط (وعلى lg تُجمع في قائمة «المزيد»)
 * حتى لا يفيض شريط التنقل على عرض 1024px.
 */
const mainNav = [
  { key: "nav.home", href: "/", priority: true },
  { key: "nav.communityNews", href: "/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D8%A7%D9%84%D8%AC%D8%A7%D9%84%D9%8A%D8%A9", priority: true },
  { key: "nav.syriaNews", href: "/news?newsCategory=syria", priority: true },
  { key: "nav.netherlandsNews", href: "/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D9%87%D9%88%D9%84%D9%86%D8%AF%D8%A7", priority: true },
  { key: "nav.europeNews", href: "/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D8%A3%D9%88%D8%B1%D9%88%D8%A8%D8%A7", priority: true },
  { key: "nav.economy", href: "/news?category=%D8%A7%D9%82%D8%AA%D8%B5%D8%A7%D8%AF%20%D9%88%D8%A3%D8%B9%D9%85%D8%A7%D9%84" },
  { key: "nav.technology", href: "/technology" },
  { key: "nav.culture", href: "/news?category=%D8%AB%D9%82%D8%A7%D9%81%D8%A9%20%D9%88%D9%81%D9%86" },
  { key: "nav.videos", href: "/news?category=%D9%81%D9%8A%D8%AF%D9%8A%D9%88%D9%87%D8%A7%D8%AA" },
  { key: "nav.events", href: "/events" },
  { key: "nav.gallery", href: "/gallery" },
];

interface ServiceItem {
  key: string;
  subKey: string;
  href: string;
  icon: any;
  badge?: string;
  iconColor: string;
  featureKey?: string;
}

interface ServiceGroup {
  titleKey: string;
  items: ServiceItem[];
}

const serviceGroups: ServiceGroup[] = [
  {
    titleKey: "nav.communityServicesGroup",
    items: [
      {
        key: "nav.services",
        subKey: "nav.servicesSub",
        href: "/services",
        icon: Briefcase,
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
      {
        key: "nav.members",
        subKey: "nav.membersSub",
        href: "/members",
        icon: Users,
        featureKey: "map",
        iconColor: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 border-sky-200/60 dark:border-sky-800/40",
      },
      {
        key: "nav.membershipCard",
        subKey: "nav.membershipCardSub",
        href: "/membership-card",
        icon: CreditCard,
        featureKey: "membership_card",
        iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/40",
      },
      {
        key: "nav.communityMap",
        subKey: "nav.communityMapSub",
        href: "/map",
        featureKey: "map",
        icon: MapPin,
        iconColor: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-800/40",
      },
      {
        key: "nav.verifyPass",
        subKey: "nav.verifyPassSub",
        href: "/verify-card",
        icon: QrCode,
        badge: "PARTNER",
        featureKey: "verify_card",
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
      {
        key: "nav.emergency",
        subKey: "nav.emergencySub",
        href: "/emergency",
        featureKey: "emergency",
        icon: ShieldAlert,
        badge: "SOS",
        iconColor: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border-red-200/60 dark:border-red-800/40",
      },
      {
        key: "nav.prayers",
        subKey: "nav.prayersSub",
        href: "/prayers",
        icon: Moon,
        badge: "PRAYERS",
        featureKey: "prayers",
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
    ],
  },
  {
    titleKey: "nav.smartToolsGroup",
    items: [
      {
        key: "nav.briefScanner",
        subKey: "nav.briefScannerSub",
        href: "/services/brief-scanner",
        icon: Sparkles,
        badge: "AI",
        featureKey: "brief_scanner",
        iconColor: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 border-purple-200/60 dark:border-purple-800/40",
      },
      {
        key: "nav.cvBuilder",
        subKey: "nav.cvBuilderSub",
        href: "/services/cv-builder",
        icon: FileText,
        featureKey: "cv_builder",
        iconColor: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50 border-teal-200/60 dark:border-teal-800/40",
      },
      {
        key: "nav.inburgering",
        subKey: "nav.inburgeringSub",
        href: "/inburgering",
        icon: GraduationCap,
        badge: "KNM",
        featureKey: "inburgering",
        iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/40",
      },
      {
        key: "nav.jobs",
        subKey: "nav.jobsSub",
        href: "/jobs",
        icon: Briefcase,
        badge: "JOBS",
        featureKey: "jobs",
        iconColor: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/60 dark:border-indigo-800/40",
      },
      {
        key: "nav.toeslagenCalculator",
        subKey: "nav.toeslagenCalculatorSub",
        href: "/services/toeslagen-calculator",
        icon: Calculator,
        badge: "2026",
        featureKey: "toeslagen_calculator",
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
      {
        key: "nav.spreekuur",
        subKey: "nav.spreekuurSub",
        href: "/spreekuur",
        icon: Scale,
        badge: "CONSULT",
        featureKey: "spreekuur",
        iconColor: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border-blue-200/60 dark:border-blue-800/40",
      },
    ],
  },
  {
    titleKey: "nav.economicEmpowermentGroup",
    items: [
      {
        key: "nav.zzpHub",
        subKey: "nav.zzpHubSub",
        href: "/services/zzp",
        icon: Coins,
        badge: "ZZP",
        featureKey: "zzp",
        iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/40",
      },
      {
        key: "nav.besparen",
        subKey: "nav.besparenSub",
        href: "/services/besparen",
        icon: TrendingDown,
        badge: "-600€",
        featureKey: "besparen",
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
      {
        key: "nav.bazaar",
        subKey: "nav.bazaarSub",
        href: "/services/bazaar",
        icon: ChefHat,
        badge: "BAZAAR",
        featureKey: "bazaar",
        iconColor: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-800/40",
      },
      {
        key: "nav.b2bNetwork",
        subKey: "nav.b2bNetworkSub",
        href: "/services/b2b",
        icon: Truck,
        badge: "B2B",
        featureKey: "b2b",
        iconColor: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border-blue-200/60 dark:border-blue-800/40",
      },
      {
        key: "nav.academy",
        subKey: "nav.academySub",
        href: "/services/academy",
        icon: Award,
        badge: "VCA",
        featureKey: "academy",
        iconColor: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/60 dark:border-indigo-800/40",
      },
      {
        key: "nav.cashback",
        subKey: "nav.cashbackSub",
        href: "/services/cashback",
        icon: CreditCard,
        badge: "CASHBACK",
        featureKey: "cashback",
        iconColor: "text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-950/50 border-yellow-200/60 dark:border-yellow-800/40",
      },
    ],
  },
  {
    titleKey: "nav.perksAndMediaGroup",
    items: [
      {
        key: "nav.marktplaats",
        subKey: "nav.marktplaatsSub",
        href: "/marktplaats",
        icon: ShoppingBag,
        badge: "MARKT",
        featureKey: "marktplaats",
        iconColor: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50 border-teal-200/60 dark:border-teal-800/40",
      },
      {
        key: "nav.discounts",
        subKey: "nav.discountsSub",
        href: "/services/discounts",
        icon: Tag,
        featureKey: "discounts",
        iconColor: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-800/40",
      },
      {
        key: "nav.pricing",
        subKey: "nav.pricingSub",
        href: "/pricing",
        icon: Crown,
        featureKey: "pricing",
        iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/40",
      },
      {
        key: "nav.solidarity",
        subKey: "nav.solidaritySub",
        href: "/solidarity",
        icon: HeartHandshake,
        badge: "ANBI",
        featureKey: "solidarity",
        iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-800/40",
      },
    ],
  },
];

const secondaryNav: Array<{ key: string; href: string; featureKey?: string }> = [
  { key: "nav.about", href: "/about" },
  { key: "nav.regulations", href: "/regulations" },
  { key: "nav.volunteer", href: "/volunteer" },
  { key: "nav.contact", href: "/contact" },
  { key: "nav.donate", href: "/donate", featureKey: "solidarity" },
];

/**
 * المفتاح الرئيسي لقائمة «كافة الخدمات والميزات».
 * ما دام مغلقاً (services_mega_menu = false) لا تظهر القائمة الشاملة إطلاقاً،
 * ويبقى في الشريط العام رابطان مباشران فقط لخدمتين مجانيتين:
 * مواقيت الصلاة + دليل الطوارئ (SOS).
 */
const SERVICES_MEGA_MENU_FLAG = "services_mega_menu";

const directServiceLinks = [
  {
    key: "nav.prayers",
    href: "/prayers",
    featureKey: "prayers",
    icon: Moon,
    iconColor: "text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "nav.emergency",
    href: "/emergency",
    featureKey: "emergency",
    icon: ShieldAlert,
    iconColor: "text-red-600 dark:text-red-400",
  },
];

export function SiteHeader() {
  const t = useTranslations();
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [open, setOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const servicesDropdownRef = useRef<HTMLDivElement>(null);
  const moreDropdownRef = useRef<HTMLDivElement>(null);
  const { data: session } = useSession();
  const { isVisible: isFeatureVisible } = useFeatureFlags();
  const showServicesMegaMenu = isFeatureVisible(SERVICES_MEGA_MENU_FLAG);
  const visibleDirectLinks = directServiceLinks.filter((item) => isFeatureVisible(item.featureKey));

  // القائمة الشاملة (وكل الخدمات المؤجلة بداخلها) لا تُحسب إطلاقاً إلا عند تفعيل المفتاح الرئيسي.
  const visibleServiceGroups = showServicesMegaMenu
    ? serviceGroups
        .map((g) => ({
          ...g,
          items: g.items.filter((item) => !item.featureKey || isFeatureVisible(item.featureKey)),
        }))
        .filter((g) => g.items.length > 0)
    : [];

  const mainItems = mainNav.map(i => ({ label: t(i.key!), href: i.href, priority: !!i.priority }));
  const moreItems = mainItems.filter(i => !i.priority);
  const secondaryItems = secondaryNav.filter(i => !i.featureKey || isFeatureVisible(i.featureKey)).map(i => ({ label: t(i.key!), href: i.href }));

  // إغلاق القوائم المنسدلة عند النقر خارجها
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (servicesDropdownRef.current && !servicesDropdownRef.current.contains(event.target as Node)) {
        setServicesMenuOpen(false);
      }
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="bg-card text-card-foreground border-b border-border shadow-sm sticky top-0 z-50">
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 h-16 lg:h-20 min-w-0">
          {/* Logo & Flags */}
          <Link href="/" className="flex items-center gap-2 min-w-0 shrink">
            <SgnLogo size={64} className="w-10 h-10 sm:w-14 sm:h-14 lg:w-16 lg:h-16 shrink-0" priority />
            <div className="flex items-center gap-2 min-w-0" dir={isRtl ? "rtl" : "ltr"}>
              <FreeSyrianFlag className="hidden sm:block w-8 h-5 shrink-0 transition-transform hover:scale-105" />
              <span className="text-[11px] sm:text-base font-bold text-[#1a5632] whitespace-nowrap truncate max-w-[38vw] sm:max-w-none px-0.5">
                {t("site.shortTitle")}
              </span>
              <DutchFlag className="hidden sm:block w-8 h-5 shrink-0 transition-transform hover:scale-105" />
            </div>
          </Link>

          {/* User Controls & Language */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {session && <NotificationBell />}
            <ThemeToggle />
            <LanguageSwitcher />
            {session ? (
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="w-9 h-9 rounded-full bg-[#c8a84e] flex items-center justify-center text-white font-bold text-sm overflow-hidden focus:outline-none border-2 border-transparent hover:border-[#1a5632] transition-all cursor-pointer"
                >
                  {session.user?.image ? (
                    <img src={session.user.image} alt="" className="w-full h-full object-cover" />
                  ) : (
                    (session.user?.name || "?").charAt(0)
                  )}
                </button>
                {userMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setUserMenuOpen(false)} />
                    <div className="absolute ltr:right-0 rtl:left-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-xl shadow-xl py-2 z-40">
                      <div className={`px-4 py-2 border-b border-gray-50 dark:border-slate-800 ${isRtl ? "text-right" : "text-left"}`}>
                        <p className="text-[10px] text-gray-400">{t("dashboard.welcome")}</p>
                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate" title={session.user?.name || ""}>
                          {session.user?.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5" title={session.user?.email || ""}>
                          {session.user?.email}
                        </p>
                      </div>
                      <Link href="/messages" onClick={() => setUserMenuOpen(false)} className={`block w-full ${isRtl ? "text-right" : "text-left"} px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800 font-medium`}>
                        {t("chat.title")}
                      </Link>
                      {(session.user as any)?.role === "admin" && (
                        <Link href="/dashboard/v2" onClick={() => setUserMenuOpen(false)} className={`block w-full ${isRtl ? "text-right" : "text-left"} px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800 font-medium`}>
                          {t("nav.dashboard")}
                        </Link>
                      )}
                      <Link href="/dashboard/v2/settings" onClick={() => setUserMenuOpen(false)} className={`block w-full ${isRtl ? "text-right" : "text-left"} px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800`}>
                        {t("dashboard.memberProfile")}
                      </Link>
                      <Link href="/dashboard/v2/settings" onClick={() => setUserMenuOpen(false)} className={`block w-full ${isRtl ? "text-right" : "text-left"} px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800`}>
                        {t("dashboard.settings")}
                      </Link>
                      <hr className="my-1 border-gray-50 dark:border-slate-800" />
                      <button onClick={() => { setUserMenuOpen(false); signOut({ callbackUrl: "/login" }); }} className={`block w-full ${isRtl ? "text-right" : "text-left"} px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium cursor-pointer`}>
                        {t("auth.logout")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link href="/login" className="px-2.5 sm:px-3 py-1.5 bg-[#1a5632] text-white rounded-lg text-[11px] sm:text-sm font-medium hover:bg-[#0f3d23] transition-colors whitespace-nowrap">
                  {t("nav.login")}
                </Link>
                <Link href="/signup" className="hidden sm:inline-flex px-3 py-1.5 border border-[#1a5632] text-[#1a5632] dark:text-emerald-400 dark:border-emerald-500/60 rounded-lg text-xs sm:text-sm font-medium hover:bg-[#1a5632]/10 transition-colors whitespace-nowrap">
                  {t("nav.signup")}
                </Link>
              </div>
            )}
            <button className="lg:hidden p-2 text-muted-foreground hover:text-primary" onClick={() => setOpen(!open)} title={open ? "Close Menu" : "Open Menu"} aria-label={open ? "Close Menu" : "Open Menu"}>
              {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Main Navigation Bar */}
      <div className="hidden lg:block border-t border-border bg-muted/40">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center justify-between gap-2 py-1.5 min-w-0" dir={isRtl ? "rtl" : "ltr"}>
            {/* Primary Content Links */}
            <div className="flex items-center gap-0.5 xl:gap-1 min-w-0">
              {mainItems.map((c) => (
                <Link
                  key={c.label}
                  href={c.href}
                  className={`px-2 xl:px-3 py-1.5 text-[13px] xl:text-sm text-muted-foreground hover:text-primary hover:bg-card rounded-lg transition-colors font-medium whitespace-nowrap ${
                    c.priority ? "inline-flex" : "hidden xl:inline-flex"
                  }`}
                >
                  {c.label}
                </Link>
              ))}

              {/* قائمة «المزيد» تظهر على عرض lg فقط (حيث لا تكفي المساحة لكل الروابط) */}
              {moreItems.length > 0 && (
                <div className="relative xl:hidden" ref={moreDropdownRef}>
                  <button
                    onClick={() => setMoreMenuOpen(!moreMenuOpen)}
                    className="flex items-center gap-1 px-2 py-1.5 text-[13px] font-medium text-muted-foreground hover:text-primary hover:bg-card rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    aria-expanded={moreMenuOpen}
                  >
                    <span>{t("nav.more")}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${moreMenuOpen ? "rotate-180" : ""}`} />
                  </button>
                  {moreMenuOpen && (
                    <div
                      className={`absolute top-full mt-2 ${isRtl ? "left-0" : "right-0"} w-52 bg-card border border-border shadow-xl rounded-xl py-1.5 z-50`}
                    >
                      {moreItems.map((c) => (
                        <Link
                          key={c.label}
                          href={c.href}
                          onClick={() => setMoreMenuOpen(false)}
                          className="block px-4 py-2 text-[13px] text-card-foreground hover:bg-muted rounded-lg mx-1"
                        >
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* الخدمات العامة: الرابطان المباشران (الصلاة + الطوارئ) أو القائمة الشاملة عند تفعيل مفتاحها الرئيسي */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!showServicesMegaMenu &&
                visibleDirectLinks.map((item) => {
                  const IconComponent = item.icon;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] xl:text-sm font-bold text-card-foreground bg-card hover:bg-muted border border-border/80 hover:border-[#1a5632]/40 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <IconComponent className={`w-4 h-4 ${item.iconColor}`} />
                      <span>{t(item.key)}</span>
                    </Link>
                  );
                })}

              {/* Services Dropdown Button & Mega Menu — يظهر فقط عند تفعيل services_mega_menu */}
              {showServicesMegaMenu && (
              <div className="relative shrink-0" ref={servicesDropdownRef}>
              <button
                onClick={() => setServicesMenuOpen(!servicesMenuOpen)}
                onMouseEnter={() => setServicesMenuOpen(true)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-bold rounded-xl transition-all border cursor-pointer ${
                  servicesMenuOpen
                    ? "bg-[#1a5632] text-white border-[#1a5632] shadow-sm"
                    : "bg-card hover:bg-muted text-card-foreground border-border/80 hover:border-[#1a5632]/40"
                }`}
              >
                <Sparkles className={`w-4 h-4 ${servicesMenuOpen ? "text-[#c8a84e]" : "text-amber-500"}`} />
                <span>{t("nav.allServices")}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${servicesMenuOpen ? "rotate-180" : ""}`} />
              </button>

              {/* Services Floating Mega Menu */}
              {servicesMenuOpen && (
                <div
                  onMouseLeave={() => setServicesMenuOpen(false)}
                  className={`absolute top-full mt-2 ${
                    isRtl ? "left-0" : "right-0"
                  } ${visibleServiceGroups.length <= 2 ? "w-[680px]" : "w-[1100px]"} max-w-[96vw] bg-card/95 backdrop-blur-xl border border-border shadow-2xl rounded-2xl p-6 z-50 animate-in fade-in slide-in-from-top-2 duration-150`}
                >
                  <div className={`grid grid-cols-1 sm:grid-cols-2 ${visibleServiceGroups.length <= 2 ? "lg:grid-cols-2" : visibleServiceGroups.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"} gap-4`}>
                    {visibleServiceGroups.map(group => (
                      <div key={group.titleKey} className="space-y-3">
                        <h4 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground/80 pb-1.5 border-b border-border/50 flex items-center gap-1.5">
                          <span>{t(group.titleKey)}</span>
                        </h4>
                        <div className="space-y-1.5">
                          {group.items.map(item => {
                            const IconComponent = item.icon;
                            return (
                              <Link
                                key={item.key}
                                href={item.href}
                                onClick={() => setServicesMenuOpen(false)}
                                className="group flex items-start gap-3 p-2.5 rounded-xl hover:bg-muted/80 transition-all border border-transparent hover:border-border/50"
                              >
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 mt-0.5 transition-transform group-hover:scale-105 ${item.iconColor}`}>
                                  <IconComponent className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-bold text-card-foreground group-hover:text-primary transition-colors leading-snug">
                                      {t(item.key)}
                                    </span>
                                    {item.badge && (
                                      <span className="px-1.5 py-0.2 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-black rounded text-[9px] uppercase tracking-wider">
                                        {item.badge}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-muted-foreground line-clamp-2 leading-normal mt-0.5">
                                    {t(item.subKey)}
                                  </p>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Dropdown Footer CTA */}
                  <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="text-[11px]">{t("nav.servicesDesc")}</span>
                    <Link
                      href="/services"
                      onClick={() => setServicesMenuOpen(false)}
                      className="text-xs font-bold text-[#1a5632] dark:text-emerald-400 hover:underline"
                    >
                      {t("nav.services")} &larr;
                    </Link>
                  </div>
                </div>
              )}
              </div>
              )}
            </div>
          </nav>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {open && (
        <div className="lg:hidden border-t border-border bg-card text-card-foreground">
          <div className="px-4 py-3 space-y-4 max-h-[80vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
            {/* Primary News & Content Links */}
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-2 px-1">
                {isRtl ? "الأخبار والمحتوى" : (locale === "nl" ? "Nieuws & Inhoud" : "News & Content")}
              </p>
              <div className="grid grid-cols-2 gap-1">
                {mainItems.map(c => (
                  <Link
                    key={c.label}
                    href={c.href}
                    className="px-3 py-2 text-card-foreground hover:bg-muted rounded-lg text-xs font-medium truncate"
                    onClick={() => setOpen(false)}
                  >
                    {c.label}
                  </Link>
                ))}
              </div>
            </div>

            <hr className="border-border/60" />

            {/* الخدمات المباشرة المجانية: تظهر بدل القائمة الشاملة ما دام المفتاح الرئيسي مغلقاً */}
            {!showServicesMegaMenu && visibleDirectLinks.length > 0 && (
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-2 px-1 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t("nav.freeServices")}</span>
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {visibleDirectLinks.map((item) => {
                    const IconComponent = item.icon;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        className="flex items-center gap-2 px-3 py-2 text-card-foreground hover:bg-muted rounded-xl text-xs font-bold transition-colors"
                        onClick={() => setOpen(false)}
                      >
                        <IconComponent className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                        <span className="leading-snug">{t(item.key)}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Services & Tools Section — المفتاح الرئيسي services_mega_menu */}
            {showServicesMegaMenu && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-2 px-1 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{t("nav.allServices")}</span>
              </p>
              <div className="space-y-1">
                {visibleServiceGroups.flatMap(g => g.items).map(item => {
                  const IconComponent = item.icon;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className="flex items-center gap-3 px-3 py-2 text-card-foreground hover:bg-muted rounded-xl text-xs font-bold transition-colors"
                      onClick={() => setOpen(false)}
                    >
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 ${item.iconColor}`}>
                        <IconComponent className="w-3.5 h-3.5" />
                      </div>
                      <span className="leading-snug">{t(item.key)}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.2 bg-purple-600 text-white font-black rounded text-[8px] uppercase tracking-wider mr-auto rtl:mr-auto rtl:ml-0 ltr:ml-auto">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
            )}

            <hr className="border-border/60" />

            {/* Secondary Links */}
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-2 px-1">
                {isRtl ? "عن الجالية" : (locale === "nl" ? "Over de Gemeenschap" : "About the Community")}
              </p>
              <div className="grid grid-cols-2 gap-1">
                {secondaryItems.map(c => (
                  <Link
                    key={c.label}
                    href={c.href}
                    className="px-3 py-2 text-muted-foreground hover:text-card-foreground hover:bg-muted rounded-lg text-xs"
                    onClick={() => setOpen(false)}
                  >
                    {c.label}
                  </Link>
                ))}
              </div>
            </div>

            <hr className="border-border/60" />

            {/* User Session Section */}
            {session ? (
              <div className="space-y-2 px-1 py-1">
                <div className="text-xs text-muted-foreground font-bold">
                  {t("dashboard.welcome")}, {session.user?.name}
                </div>
                <Link
                  href="/messages"
                  onClick={() => setOpen(false)}
                  className="block py-1.5 text-xs font-medium text-card-foreground hover:underline"
                >
                  {t("chat.title")}
                </Link>
                {(session.user as any)?.role === "admin" && (
                  <Link
                    href="/dashboard/v2"
                    onClick={() => setOpen(false)}
                    className="block py-1.5 text-xs font-bold text-[#1a5632] dark:text-emerald-400 hover:underline"
                  >
                    {t("nav.dashboard")}
                  </Link>
                )}
                <Link
                  href="/dashboard/v2/settings"
                  onClick={() => setOpen(false)}
                  className="block py-1.5 text-xs font-medium text-card-foreground hover:underline"
                >
                  {t("dashboard.memberProfile")}
                </Link>
                <button
                  onClick={() => {
                    setOpen(false);
                    signOut({ callbackUrl: "/login" });
                  }}
                  className="block w-full text-start py-1.5 text-xs font-medium text-red-600 hover:underline cursor-pointer"
                >
                  {t("auth.logout")}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  className="block text-center py-2.5 bg-[#1a5632] text-white font-bold rounded-xl text-xs"
                  onClick={() => setOpen(false)}
                >
                  {t("nav.login")}
                </Link>
                <Link
                  href="/signup"
                  className="block text-center py-2.5 border border-[#1a5632] text-[#1a5632] dark:text-emerald-400 dark:border-emerald-500/60 font-bold rounded-xl text-xs"
                  onClick={() => setOpen(false)}
                >
                  {t("nav.signup")}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
