"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { V2Shell } from "@/components/dashboard/v2-shell";
import {
  ArrowUpRight, CheckSquare, Database, FileText, Mail, MessageSquare, RefreshCw, Settings,
  ShieldCheck, Sparkles, Users,
} from "lucide-react";

type Daily = { date: string; count: number };

type Stats = {
  users: number;
  messages: number;
  events: number;
  posts: number;
  volunteers: number;
  totalViews: number;
  membersByStatus: Record<string, number>;
  usersByDay: Daily[];
  membersByDay: Daily[];
  commentsByDay: Daily[];
};

type Health = {
  status: string;
  checks: {
    database: { status: string; responseTime: number };
    facebook?: { status: string };
    api?: { status: string; version: string };
  };
};

function trend(values: Daily[] | undefined): number | null {
  if (!values || values.length < 14) return null;
  const recent = values.slice(-7).reduce((sum, d) => sum + d.count, 0);
  const previous = values.slice(-14, -7).reduce((sum, d) => sum + d.count, 0);
  if (!previous) return null;
  return Math.round(((recent - previous) / previous) * 100);
}

function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${30 - (v / max) * 26}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-20" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function DashboardV2Page() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const t = useTranslations("dashboardV2");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  const [greetingKey, setGreetingKey] = useState<"greeting" | "greetingMorning" | "greetingAfternoon" | "greetingEvening">("greeting");

  useEffect(() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) setGreetingKey("greetingMorning");
    else if (h >= 12 && h < 18) setGreetingKey("greetingAfternoon");
    else setGreetingKey("greetingEvening");
  }, []);

  const [stats, setStats] = useState<Stats | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    try {
      const [statsRes, healthRes] = await Promise.all([
        fetch("/api/dashboard/stats", { cache: "no-store" }).then((r) => {
          if (r.status === 403) {
            router.replace("/profile");
            return null;
          }
          if (!r.ok) throw new Error("stats");
          return r.json();
        }),
        fetch("/api/health?sources=true", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      if (!statsRes) return;
      setStats(statsRes);
      setHealth(healthRes);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (status === "loading") return;
    if (status === "authenticated" && session?.user?.role !== "admin") {
      router.replace("/profile");
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, status, session?.user?.role]);

  const pending = stats
    ? Object.entries(stats.membersByStatus)
      .filter(([status]) => /pending|new/i.test(status))
      .reduce((sum, [, count]) => sum + count, 0)
    : 0;

  const last14 = (daily: Daily[] | undefined) => (daily ?? []).slice(-14).map((d) => d.count);
  // عدد الأعضاء من سجل الأعضاء نفسه، لا من عدد حسابات المستخدمين.
  const memberCount = stats ? Object.values(stats.membersByStatus).reduce((sum, count) => sum + count, 0) : 0;
  const kpis = [
    { key: "members", value: memberCount, daily: stats?.membersByDay, color: "var(--primary)", icon: Users, href: "/dashboard/v2/members" },
    // لا يوجد viewsByDay في الـ API — نعرض الرقم فقط بدل رسم اتجاه من بيانات التعليقات.
    { key: "views", value: stats?.totalViews ?? 0, daily: undefined, color: "var(--secondary)", icon: ArrowUpRight, href: "/news" },
    { key: "volunteers", value: stats?.volunteers ?? 0, daily: undefined, color: "var(--primary)", icon: Users, href: "/dashboard/v2/volunteers" },
    { key: "posts", value: stats?.posts ?? 0, daily: undefined, color: "var(--secondary)", icon: FileText, href: "/dashboard/v2/content" },
  ];

  // المقالات معروضة أصلاً في نبض الجالية — لا نكررها في «يحتاج انتباهك».
  const db = health?.checks?.database;
  const facebook = health?.checks?.facebook;

  const actions = [
    { key: "approvals", value: pending, href: "/dashboard/v2/members", icon: CheckSquare },
    { key: "messages", value: stats?.messages ?? 0, href: "/dashboard/v2/messages", icon: Mail },
    { key: "tasks", value: 0, href: "/dashboard/v2/tasks", icon: CheckSquare },
    { key: "sync", value: facebook?.status === "ok" ? 0 : 1, href: "/dashboard/v2/facebook-sync", icon: RefreshCw },
  ];

  const activity = (stats?.usersByDay ?? []).slice(-7);
  const activityComments = (stats?.commentsByDay ?? []).slice(-7);
  const activityMax = Math.max(1, ...activity.map((d) => d.count), ...activityComments.map((d) => d.count));

  return (
    <V2Shell active="/dashboard/v2" section={t("breadcrumbOverview")}>
      <div className="mb-6 flex justify-end">
        <button
          onClick={() => void load()}
          title={t("retry")}
          aria-label={t("retry")}
          className="rounded-xl border border-border bg-card p-2 text-muted-foreground shadow-sm hover:bg-accent"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {error ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-6 py-8 text-center text-sm font-bold text-destructive">
          {t("error")}
          <button onClick={() => void load()} className="mr-2 underline">{t("retry")}</button>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          {t("loading")}
        </div>
      ) : (
        <div className="space-y-8">
          <section className="relative overflow-hidden rounded-[26px] bg-primary px-7 py-8 text-primary-foreground shadow-[0_18px_40px_-18px_rgba(18,59,36,0.65)] sm:px-10 sm:py-10">
            <div
              className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full opacity-25 blur-2xl"
              style={{ background: "radial-gradient(circle, var(--secondary) 0%, transparent 70%)" }}
            />
            <div
              className="pointer-events-none absolute bottom-0 right-0 h-40 w-40 opacity-[0.07]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(45deg, var(--secondary) 0 1px, transparent 1px 14px), repeating-linear-gradient(-45deg, var(--secondary) 0 1px, transparent 1px 14px)",
              }}
            />
            <div className="relative">
              <p className="mb-3 text-[10px] font-black uppercase tracking-[0.22em] text-secondary/80">
                {t("officialDashboard")} · {t("communityName")}
              </p>
              <h1 className="text-2xl font-black tracking-tight sm:text-[32px] text-primary-foreground">
                {t(greetingKey, { name: session?.user?.name ?? "" })}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-primary-foreground/80">{t("subtitle")}</p>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-black tracking-tight text-foreground">{t("tasksTitle")}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{t("tasksNote")}</p>
              </div>
              <span className="rounded-full bg-accent px-3 py-1 text-[10px] font-black text-accent-foreground">
                {formatLocalizedDigits(actions.length, locale)}
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {actions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.key}
                    href={action.href as "/dashboard/v2/members"}
                    className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[0_4px_16px_-8px_rgba(0,0,0,0.1)] transition-all hover:-translate-y-0.5 hover:border-ring hover:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.2)]"
                  >
                    <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-secondary" />
                    <div className="flex items-start justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-primary">
                        <Icon size={20} />
                      </div>
                      <ArrowUpRight size={16} className="text-secondary opacity-50 transition-opacity group-hover:opacity-100" />
                    </div>
                    <p className="mt-4 text-xs font-bold text-muted-foreground">{t(`task.${action.key}`)}</p>
                    <p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-foreground">
                      {formatLocalizedDigits(action.value.toLocaleString(), locale)}
                    </p>
                    <p className="mt-3 text-[11px] font-bold text-primary">{t("view")}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="mb-4 text-lg font-black tracking-tight text-foreground">{t("pulseTitle")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((kpi) => {
                const Icon = kpi.icon;
                const change = trend(kpi.daily);
                return (
                  <Link
                    key={kpi.key}
                    href={kpi.href as "/dashboard/v2/members"}
                    className="rounded-2xl border border-border bg-card p-5 shadow-[0_4px_16px_-8px_rgba(0,0,0,0.1)] transition-all hover:-translate-y-0.5 hover:border-ring"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl"
                        style={{ backgroundColor: "var(--accent)", color: kpi.color }}
                      >
                        <Icon size={17} />
                      </div>
                      <Spark values={last14(kpi.daily)} color={kpi.color} />
                    </div>
                    <p className="mt-4 text-xs font-bold text-muted-foreground">{t(`kpi.${kpi.key}`)}</p>
                    <p className="mt-1 text-2xl font-black tabular-nums tracking-tight text-foreground">
                      {formatLocalizedDigits(kpi.value.toLocaleString(), locale)}
                    </p>
                    <div className="mt-3 border-t border-border pt-3">
                      {change === null ? (
                        <span className="text-[11px] text-muted-foreground">{t("noData")}</span>
                      ) : (
                        <span className={`text-[11px] font-black ${change >= 0 ? "text-primary" : "text-destructive"}`}>
                          {change > 0 ? "+" : ""}
                          {formatLocalizedDigits(change, locale)}{tCommon("percentSign")}
                          <span className="mr-1 font-normal text-muted-foreground">{t("trendNote")}</span>
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section id="ai-assistant" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={17} className="text-muted-foreground" />
              <h2 className="text-sm font-black text-foreground">{t("aiHubTitle")}</h2>
            </div>
            <p className="mb-5 text-xs leading-relaxed text-muted-foreground">{t("aiHubNote")}</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { key: "content", href: "/dashboard/v2/content", icon: FileText },
                { key: "comments", href: "/dashboard/v2/comments", icon: MessageSquare },
                { key: "messages", href: "/dashboard/v2/messages", icon: Mail },
                { key: "identity", href: "/dashboard/v2/members", icon: ShieldCheck },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.key}
                    href={card.href as "/dashboard/v2/content"}
                    className="group rounded-xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-ring"
                  >
                    <div className="flex items-center justify-between">
                      <Icon size={18} className="text-primary" />
                      <ArrowUpRight size={14} className="text-secondary opacity-50 group-hover:opacity-100" />
                    </div>
                    <p className="mt-3 text-xs font-black text-foreground">{t(`aiHubCards.${card.key}.title`)}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{t(`aiHubCards.${card.key}.note`)}</p>
                    <p className="mt-3 text-[11px] font-bold text-primary">{t("view")}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
              <h2 className="text-sm font-black text-foreground">{t("activityTitle")}</h2>
              <p className="mt-1 text-[11px] text-muted-foreground">{t("activityNote")}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-[10px] font-bold text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                  {t("legendUsers")}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-secondary" />
                  {t("legendComments")}
                </span>
              </div>
              <div className="mt-6 flex h-36 items-end justify-between gap-2" dir="ltr">
                {activity.map((day, index) => {
                  const second = activityComments[index]?.count ?? 0;
                  return (
                    <div key={day.date} className="flex h-full flex-1 flex-col justify-end gap-2">
                      <div className="flex h-full items-end justify-center gap-1">
                        <div
                          className="w-3 rounded-t-md bg-primary"
                          style={{ height: `${Math.max(4, (day.count / activityMax) * 100)}%` }}
                        />
                        <div
                          className="w-3 rounded-t-md bg-secondary"
                          style={{ height: `${Math.max(4, (second / activityMax) * 100)}%` }}
                        />
                      </div>
                      <span className="text-center text-[9px] font-bold text-muted-foreground">
                        {formatLocalizedDigits(day.date.slice(5), locale)}
                      </span>
                    </div>
                  );
                })}
                {activity.length === 0 && <div className="m-auto text-xs text-muted-foreground">{t("noData")}</div>}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <h2 className="mb-5 text-sm font-black text-foreground">{t("systemTitle")}</h2>
              <ul className="divide-y divide-border">
                <li className="flex items-center justify-between py-3 text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground"><Database size={15} className="text-primary" />{t("database")}</span>
                  <span className="font-black tabular-nums text-foreground">
                    {db ? `${formatLocalizedDigits(db.responseTime, locale)} ${t("milliseconds")}` : t("noData")}
                  </span>
                </li>
                <li className="flex items-center justify-between py-3 text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground"><RefreshCw size={15} className="text-primary" />{t("sync")}</span>
                  <span className="font-black text-foreground">
                    {facebook ? (facebook.status === "ok" ? t("syncActive") : t("syncIdle")) : t("noData")}
                  </span>
                </li>
                <li className="flex items-center justify-between py-3 text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground"><Settings size={15} className="text-primary" />{t("apiVersion")}</span>
                  <span className="font-black tabular-nums text-foreground">
                    {health?.checks?.api?.version ? formatLocalizedDigits(health.checks.api.version, locale) : t("noData")}
                  </span>
                </li>
              </ul>
            </div>
          </section>

        </div>
      )}
    </V2Shell>
  );
}
