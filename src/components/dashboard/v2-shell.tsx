"use client";

import { signOut, useSession } from "next-auth/react";
import Image from "next/image";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { CORE_DEPARTMENTS } from "@/lib/org-rbac";
import { NotificationBell } from "@/components/notification-bell";
import LanguageSwitcher from "@/components/language-switcher";
import { useTheme } from "next-themes";
import {
  BarChart3, Bell, Briefcase, Calendar, CalendarHeart, CheckSquare, ChevronDown, ClipboardList, CreditCard, Cpu, Database, Facebook, FileText, Handshake, History, House,
  Folder, Heart, Image as ImageIcon, Landmark, LayoutDashboard, LogOut, Mail, Menu, MessageSquare,
  MousePointerClick, Network, Printer, ScrollText, Search, Shield, SlidersHorizontal, Smartphone, Sparkles, Sun, Target, UserCog, Users,
  Wallet, X, Moon,
} from "lucide-react";

type NavItem = { key: string; href: string; icon: typeof Users };

const groups: { key: string; items: NavItem[] }[] = [
  {
    key: "today",
    items: [
      { key: "overview", href: "/dashboard/v2", icon: LayoutDashboard },
      { key: "approvals", href: "/dashboard/v2/approvals", icon: ClipboardList },
      { key: "organization", href: "/dashboard/v2/organization", icon: Network },
      { key: "aiHub", href: "/dashboard/v2#ai-assistant", icon: Sparkles },
      { key: "workPlans", href: "/dashboard/v2/work-plans", icon: Briefcase },
      { key: "proposals", href: "/dashboard/v2/proposals", icon: FileText },
      { key: "tasks", href: "/dashboard/v2/tasks", icon: CheckSquare },
    ],
  },
  {
    key: "community",
    items: [
      { key: "members", href: "/dashboard/v2/members", icon: Users },
      { key: "membershipOverview", href: "/dashboard/v2/membership-overview", icon: Users },
      { key: "membershipCards", href: "/dashboard/v2/membership-cards", icon: CreditCard },
      { key: "board", href: "/dashboard/v2/board", icon: Landmark },
      { key: "comments", href: "/dashboard/v2/comments", icon: MessageSquare },
      { key: "messages", href: "/dashboard/v2/messages", icon: Mail },
      { key: "events", href: "/dashboard/v2/events", icon: Calendar },
      { key: "content", href: "/dashboard/v2/content", icon: FileText },
      { key: "volunteers", href: "/dashboard/v2/volunteers", icon: Heart },
    ],
  },
  {
    key: "operations",
    items: [
      { key: "subscribers", href: "/dashboard/v2/subscribers", icon: Mail },
      { key: "ads", href: "/dashboard/v2/ads", icon: MousePointerClick },
      { key: "surveys", href: "/dashboard/v2/surveys", icon: ClipboardList },
      { key: "regulations", href: "/dashboard/v2/regulations", icon: ScrollText },
      { key: "vault", href: "/dashboard/v2/vault", icon: Folder },
      { key: "membershipSettings", href: "/dashboard/v2/membership-settings", icon: SlidersHorizontal },
      { key: "documentsGenerator", href: "/dashboard/v2/documents-generator", icon: Printer },
      { key: "facebookSync", href: "/dashboard/v2/facebook-sync", icon: Facebook },
    ],
  },
  {
    key: "system",
    items: [
      { key: "system", href: "/dashboard/v2/system", icon: Database },
      { key: "users", href: "/dashboard/v2/users", icon: Shield },
      { key: "auditLogs", href: "/dashboard/v2/audit-logs", icon: History },
      { key: "media", href: "/dashboard/v2/media", icon: ImageIcon },
      { key: "stats", href: "/dashboard/v2/stats", icon: BarChart3 },
      { key: "settings", href: "/dashboard/v2/settings", icon: UserCog },
      { key: "featureFlags", href: "/dashboard/v2/feature-flags", icon: SlidersHorizontal },
      { key: "mobileControl", href: "/dashboard/v2/mobile-control", icon: Smartphone },
      { key: "slaMonitor", href: "/dashboard/v2/sla-monitor", icon: Target },
      { key: "weeklyReports", href: "/dashboard/v2/reports/weekly", icon: BarChart3 },
    ],
  },
  {
    key: "finance",
    items: [{ key: "finance", href: "/dashboard/v2/finance", icon: Wallet }],
  },
];

const officeIconMap: Record<string, typeof Users> = {
  dept_board: Landmark,
  dept_finance: Wallet,
  dept_media: ImageIcon,
  dept_org: Handshake,
  dept_org_women: Heart,
  dept_tech: Cpu,
  dept_events: CalendarHeart,
};

function LogoBadge({ size }: { size: number }) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full border-2 border-[#c8a84e] bg-white shadow-lg shadow-black/20 dark:bg-card dark:border-[#c8a84e]"
      style={{ width: size, height: size }}
    >
      <Image src="/logo.png" alt="SGN" fill sizes={`${size}px`} className="object-contain" priority />
    </div>
  );
}

export function V2Shell({
  active,
  section,
  children,
}: {
  active: string;
  section: string;
  children: ReactNode;
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const t = useTranslations("dashboardV2");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { theme, setTheme } = useTheme();

  const userRoleLevel = session?.user?.roleLevel ?? 3;
  const userDepartmentId = session?.user?.departmentId ?? null;
  const isSystemOwner = Boolean(session?.user?.isSystemOwner);
  const isAdmin = userRoleLevel <= 1 || isSystemOwner;

  // المكاتب السبعة الرسمية مع روابط لوحاتها ومهامها
  const officeItems: NavItem[] = CORE_DEPARTMENTS.map((dept) => ({
    key: `office-${dept.id}`,
    href: `/dashboard/v2/offices/${dept.slug}`,
    icon: officeIconMap[dept.id] ?? Users,
  }));

  // قسم "المكاتب والإدارات" للمشرفين فقط (Admin / Leadership / System Owner)
  const officesGroup: { key: string; items: NavItem[] } = {
    key: "offices",
    items: [
      { key: "offices-overview", href: "/dashboard/v2/offices", icon: LayoutDashboard },
      ...officeItems,
      { key: "offices-permissions", href: "/dashboard/v2/offices/permissions", icon: Shield },
      { key: "offices-plans", href: "/dashboard/v2/offices/plans", icon: Briefcase },
    ],
  };

  // قسم "مكتبي ومهماتي" لمديري المكاتب غير المشرفين (غير الأدمن)
  const ownOfficeGroup: { key: string; items: NavItem[] } | null = isAdmin
    ? null
    : userDepartmentId
      ? {
        key: "own-office",
        items: [
          { key: "own-office-dashboard", href: `/dashboard/v2/offices/${userDepartmentId}`, icon: LayoutDashboard },
          { key: "own-office-tasks", href: `/dashboard/v2/offices/${userDepartmentId}/tasks`, icon: CheckSquare },
          { key: "send-news-to-media", href: "/dashboard/v2/media/send", icon: Mail },
        ],
      }
      : null;

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pendingAlerts, setPendingAlerts] = useState<{ pendingMembersCount: number; pendingMembers: Array<{ id: string; nameAr: string; createdAt: string }>; pendingVolunteersCount: number; pendingVolunteers: Array<{ id: string; nameAr: string; createdAt: string }> } | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = { today: true };
    const activeGroup = groups.find((g) => g.items.some((item) => item.href === active));
    if (activeGroup) initial[activeGroup.key] = true;
    return initial;
  });

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  useEffect(() => {
    fetch("/api/dashboard/pending-alerts", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setPendingAlerts(data))
      .catch(() => { });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // RBAC: تحديد المجموعات الظاهرة حسب الصلاحية
  // الأدمن والقيادة والمالك النظامي يرون جميع الأقسام بما في ذلك المكاتب والنظام والمالية
  // الأعضاء العاديون يرون فقط مجموعة "اليوم" (اليوم)
  // مديري المكاتب غير المشرفين يرون "اليوم" + "مكتبي ومهماتي"
  const effectiveGroups = isAdmin
    ? [groups[0], officesGroup, groups[1], groups[2], groups[3], groups[4]]
    : ownOfficeGroup
      ? [groups[0], ownOfficeGroup]
      : [groups[0]];

  const allItems = effectiveGroups.flatMap((g) => g.items);
  const filtered = query.trim()
    ? allItems.filter((item) => t(`nav.${item.key}`).toLowerCase().includes(query.trim().toLowerCase()))
    : allItems;

  const formattedDate = formatLocalizedDigits(
    new Intl.DateTimeFormat(locale === "ar" ? "ar-SY-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-GB", {
      weekday: "long", day: "numeric", month: "long", year: "numeric",
    }).format(new Date()),
    locale,
  );

  // محتوى القائمة نفسه يُستخدم في الشريط الجانبي وفي درج الشاشات الصغيرة.
  const sidebarContent = (onNavigate?: () => void) => (
    <>
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-6 dark:border-border">
        <LogoBadge size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold tracking-tight">SGN</p>
          <p className="text-[10px] font-bold text-[#e2c77c]">{t("communityName")}</p>
        </div>
        <LanguageSwitcher className="ml-auto" />
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label={t("close")}
            className="rounded-lg border border-white/15 p-1.5 text-white/60 hover:bg-white/10 hover:text-white dark:border-border dark:text-foreground/60 dark:hover:bg-white/5"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <button
        onClick={() => {
          setPaletteOpen(true);
          onNavigate?.();
        }}
        className={`mx-4 mt-5 flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs text-white/60 ${isRtl ? "text-right" : "text-left"} hover:bg-white/10 dark:border-border dark:bg-white/5 dark:text-foreground/60 dark:hover:bg-white/10`}
      >
        <Search size={15} />
        <span className="flex-1">{t("searchPlaceholder")}</span>
        <kbd className="rounded border border-white/20 px-1.5 py-0.5 text-[9px] font-bold text-white/70 dark:border-border dark:text-foreground/70">⌘K</kbd>
      </button>

      <nav className="flex-1 space-y-3 overflow-y-auto px-4 py-6">
        {effectiveGroups.map((group) => {
          const isOpen = !!openGroups[group.key];
          return (
            <div key={group.key}>
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className="mb-1.5 flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[#e2c77c]/80 hover:bg-white/5 transition-colors dark:text-[#e2c77c]/80 dark:hover:bg-white/5"
              >
                <span>{t(`groups.${group.key}`)}</span>
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
              {isOpen && (
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.href === active;
                    return (
                      <Link
                        key={item.key}
                        href={item.href as "/dashboard/v2"}
                        onClick={onNavigate}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${isActive
                          ? `bg-white/10 font-bold text-white ${isRtl ? "border-r-2 border-[#c8a84e]" : "border-l-2 border-[#c8a84e]"}`
                          : "text-white/65 hover:bg-white/5 hover:text-white dark:text-foreground/65 dark:hover:bg-white/5 dark:hover:text-foreground"
                          }`}
                      >
                        <Icon size={17} className={isActive ? "text-[#e2c77c]" : "text-white/45 dark:text-foreground/45"} />
                        <span className="truncate">{t(`nav.${item.key}`)}</span>
                        {item.key === "members" && pendingAlerts && pendingAlerts.pendingMembersCount > 0 && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                            {pendingAlerts.pendingMembersCount}
                          </span>
                        )}
                        {item.key === "volunteers" && pendingAlerts && pendingAlerts.pendingVolunteersCount > 0 && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-white">
                            {pendingAlerts.pendingVolunteersCount}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 dark:border-border">
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 dark:bg-white/5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e2c77c] text-xs font-black text-[#123b24]">
            {(session?.user?.name ?? t("guest")).slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">{session?.user?.name ?? t("guest")}</p>
            <p className="text-[10px] text-white/50 dark:text-foreground/50">{t("adminRole")}</p>
          </div>
        </div>
        <Link
          href={`/${locale}`}
          onClick={onNavigate}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-[11px] font-bold text-white/70 hover:bg-white/5 hover:text-white dark:border-border dark:text-foreground/70 dark:hover:bg-white/5 dark:hover:text-foreground"
        >
          <House size={13} />
          {t("backToHome")}
        </Link>
        {session && (
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/login" })}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-[11px] font-bold text-white/70 hover:bg-white/5 hover:text-white dark:border-border dark:text-foreground/70 dark:hover:bg-white/5 dark:hover:text-foreground"
          >
            <LogOut size={13} />
            {t("signOut")}
          </button>
        )}
      </div>
    </>
  );

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen w-full overflow-x-hidden bg-background text-foreground font-sans flex flex-col lg:flex-row"
    >
      {/* الشريط الجانبي: عمود ثابت فقط على lg:، مخفي على الموبايل (يُفتح كدرج عند الضغط على زر القائمة) */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:shrink-0 flex-col z-30 border-border bg-card text-foreground ${isRtl ? "border-l" : "border-r"}`}
      >
        {sidebarContent()}
      </aside>

      {/* عمود المحتوى الرئيسي: يحتوي على الهيدر والمحتوى والفوتر بالترتيب العمودي (flex-col) */}
      <main className="flex flex-col flex-1 min-w-0 w-full">
        {/* الهيدر: يظهر على الموبايل فقط (lg:hidden) */}
        <header className="w-full shrink-0 sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-border bg-popover/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoBadge size={36} />
            <div className="min-w-0">
              <p className="text-xs font-black">{/* SGN */}</p>
              <p className="truncate text-[10px] font-bold text-muted-foreground">{section}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("searchPlaceholder")}
              className="rounded-xl border border-border p-2 text-muted-foreground hover:bg-accent"
            >
              <Search size={16} />
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? t("lightMode") : t("darkMode")}
              className="rounded-xl border border-border p-2 text-muted-foreground hover:bg-accent"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t("menu")}
              className="rounded-xl border border-border bg-card p-2 text-foreground hover:bg-primary"
            >
              <Menu size={16} />
            </button>
          </div>
        </header>

        {/* المحتوى الرئيسي */}
        <div className="flex-1 w-full min-w-0 overflow-x-hidden px-4 py-7 sm:px-6 sm:py-9 lg:px-10 xl:px-14">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
              <span>{t("breadcrumbDashboard")}</span>
              <span className="text-secondary">/</span>
              <span className="text-primary">{section}</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <button
                  onClick={() => setAlertsOpen(!alertsOpen)}
                  className="relative p-2 rounded-xl hover:bg-accent transition-colors"
                >
                  <Bell size={18} className="text-primary" />
                  {pendingAlerts && (pendingAlerts.pendingMembersCount + pendingAlerts.pendingVolunteersCount) > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                      {pendingAlerts.pendingMembersCount + pendingAlerts.pendingVolunteersCount}
                    </span>
                  )}
                </button>
                {alertsOpen && pendingAlerts && (
                  <div className="absolute right-0 mt-2 w-72 bg-popover border border-border rounded-xl shadow-lg z-50 p-2 text-foreground">
                    <p className="text-xs font-bold p-2 border-b border-border">{t("pendingAlerts")}</p>
                    {pendingAlerts.pendingMembers.map(m => (
                      <Link key={m.id} href={`/dashboard/v2/members/${m.id}`} className="block p-2 text-xs hover:bg-accent rounded">
                        {t("newMember")}: {m.nameAr}
                      </Link>
                    ))}
                    {pendingAlerts.pendingVolunteers.map(v => (
                      <Link key={v.id} href={`/dashboard/v2/volunteers/${v.id}`} className="block p-2 text-xs hover:bg-accent rounded">
                        {t("newVolunteer")}: {v.nameAr}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <NotificationBell />
              <span className="rounded-full border border-border bg-accent px-3 py-1.5 text-[10px] font-black text-primary">
                {formattedDate}
              </span>
            </div>
          </div>
          {children}
        </div>

        {/* الفوتر */}
        <footer className="w-full shrink-0 border-t border-border bg-popover/80 px-4 py-2 text-[10px] font-bold text-muted-foreground flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <a
              href="https://sr-coresync.com/?utm_source=sgn_platform&utm_medium=dashboard-v2"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:text-primary/80 underline underline-offset-2 transition-colors"
            >
              S&R CoreSync
            </a>
            <span className="text-muted-foreground">· v2</span>
          </div>
        </footer>
      </main>

      {/* درج الموبايل: يظهر فقط على الموبايل عند الفتح */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-[#0b2a19]/60 backdrop-blur-sm" />
          <aside
            onClick={(event) => event.stopPropagation()}
            className={`absolute top-0 flex h-full w-72 max-w-[85vw] flex-col border-[#0b2a19] bg-[#123b24] text-white ${isRtl ? "right-0 border-l" : "left-0 border-r"
              }`}
          >
            {sidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {paletteOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center bg-[#0b2a19]/50 p-4 pt-24 backdrop-blur-sm"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-2xl text-foreground"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-border px-4 py-3">
              <Search size={16} className="text-primary" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="flex-1 bg-transparent text-sm outline-none text-foreground"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-muted-foreground hover:text-primary" aria-label={t("close")}>
                <X size={16} />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">{t("noData")}</p>
              ) : (
                filtered.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        setPaletteOpen(false);
                        router.push(item.href);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-accent ${isRtl ? "text-right" : "text-left"}`}
                    >
                      <Icon size={16} className="text-primary" />
                      {t(`nav.${item.key}`)}
                    </button>
                  );
                })
              )}
            </div>
            <div className="border-t border-border bg-accent px-4 py-2 text-[10px] text-muted-foreground">{t("searchTitle")} · ESC</div>
          </div>
        </div>
      )}
    </div>
  );
}
