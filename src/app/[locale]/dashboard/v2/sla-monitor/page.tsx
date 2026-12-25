"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { Link } from "@/i18n/routing";
import { Target, Clock, AlertCircle, User, Building2, ArrowUpRight } from "lucide-react";

type SlaPlan = {
    id: string;
    title: string;
    officeName: string;
    unitId: string;
    status: string;
    submittedAt: string | null;
    hoursOverdue: number;
};

type OverdueTask = {
    id: string;
    title: string;
    officeName: string;
    unitId: string;
    assigneeName: string | null;
    assigneeId: string | null;
    dueDate: string | null;
    daysOverdue: number;
};

type SlaStats = {
    votingPlans: number;
    overdueTasks: number;
    avgHoursOverdue: number;
    avgDaysOverdue: number;
};

export default function SlaMonitorPage() {
    const { data: session } = useSession();
    const t = useTranslations("slaMonitor");
    const tCommon = useTranslations("common");
    const tNav = useTranslations("dashboardV2");
    const locale = useLocale();
    const isRtl = locale === "ar";

    const [stats, setStats] = useState<SlaStats | null>(null);
    const [votingPlans, setVotingPlans] = useState<SlaPlan[]>([]);
    const [overdueTasks, setOverdueTasks] = useState<OverdueTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    async function load() {
        setLoading(true);
        setError(false);
        try {
            const [statsRes, plansRes, tasksRes] = await Promise.allSettled([
                fetch("/api/sla-monitor/stats", { cache: "no-store" }),
                fetch("/api/sla-monitor/voting-plans", { cache: "no-store" }),
                fetch("/api/sla-monitor/overdue-tasks", { cache: "no-store" }),
            ]);
            let anyOk = false;
            if (statsRes.status === "fulfilled" && statsRes.value.ok) {
                setStats(await statsRes.value.json());
                anyOk = true;
            }
            if (plansRes.status === "fulfilled" && plansRes.value.ok) {
                const data = await plansRes.value.json();
                setVotingPlans(Array.isArray(data) ? data : []);
                anyOk = true;
            }
            if (tasksRes.status === "fulfilled" && tasksRes.value.ok) {
                const data = await tasksRes.value.json();
                setOverdueTasks(Array.isArray(data) ? data : []);
                anyOk = true;
            }
            if (!anyOk) setError(true);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [locale]);

    const planLink = (unitId: string, planId: string) =>
        `/${locale}/dashboard/v2/offices/${unitId}`;

    const taskLink = (unitId: string) =>
        `/${locale}/dashboard/v2/offices/${unitId}`;

    return (
        <V2Shell active="/dashboard/v2/sla-monitor" section={tNav("slaMonitor")}>
            <div className="mb-6 flex justify-end">
                <button
                    onClick={() => void load()}
                    title={tCommon("retry") ?? "إعادة المحاولة"}
                    aria-label={tCommon("retry") ?? "إعادة المحاولة"}
                    className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
                >
                    <Target size={15} className={loading ? "animate-spin" : ""} />
                </button>
            </div>

            {error ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center text-sm font-bold text-red-700">
                    {tCommon("error") ?? "تعذّر تحميل البيانات"}
                    <button onClick={() => void load()} className="mr-2 underline">
                        {tCommon("retry") ?? "إعادة المحاولة"}
                    </button>
                </div>
            ) : loading ? (
                <div className="rounded-2xl border border-[#e6ddc9] bg-white px-6 py-12 text-center text-sm text-[#8a958b]">
                    {tCommon("loading") ?? "جاري التحميل..."}
                </div>
            ) : (
                <div className="space-y-8">
                    <div className="relative overflow-hidden rounded-[26px] bg-[#123b24] px-7 py-8 text-white shadow-[0_18px_40px_-18px_rgba(18,59,36,0.65)] sm:px-10 sm:py-10">
                        <div className="relative">
                            <p className="mb-3 text-[10px] font-black uppercase tracking-[0.22em] text-[#e2c77c]">
                                {t("title")} · SGN
                            </p>
                            <h1 className="text-2xl font-black tracking-tight sm:text-[32px]">
                                {t("title")}
                            </h1>
                            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/65">{t("note")}</p>
                        </div>
                    </div>

                    {/* Quick stat cards */}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-2xl border border-[#e6ddc9] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-bold text-[#6f7a70]">{t("statVotingPlans")}</p>
                                    <p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-[#123b24]">
                                        {formatLocalizedDigits(stats?.votingPlans ?? 0, locale)}
                                    </p>
                                </div>
                                <Target size={20} className="text-[#b42318]" />
                            </div>
                        </div>
                        <div className="rounded-2xl border border-[#e6ddc9] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-bold text-[#6f7a70]">{t("statOverdueTasks")}</p>
                                    <p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-[#123b24]">
                                        {formatLocalizedDigits(stats?.overdueTasks ?? 0, locale)}
                                    </p>
                                </div>
                                <AlertCircle size={20} className="text-[#b42318]" />
                            </div>
                        </div>
                        <div className="rounded-2xl border border-[#e6ddc9] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-bold text-[#6f7a70]">{t("statAvgHours")}</p>
                                    <p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-[#123b24]">
                                        {formatLocalizedDigits(stats?.avgHoursOverdue ?? 0, locale)}
                                    </p>
                                </div>
                                <Clock size={20} className="text-[#8a6a1f]" />
                            </div>
                        </div>
                        <div className="rounded-2xl border border-[#e6ddc9] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-bold text-[#6f7a70]">{t("statAvgDays")}</p>
                                    <p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-[#123b24]">
                                        {formatLocalizedDigits(stats?.avgDaysOverdue ?? 0, locale)}
                                    </p>
                                </div>
                                <Building2 size={20} className="text-[#1a5632]" />
                            </div>
                        </div>
                    </div>

                    {/* Section 1: Work plans past voting SLA */}
                    <section className="rounded-2xl border border-[#e6ddc9] bg-white p-6 shadow-sm">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-black tracking-tight">{t("votingSlaTitle")}</h2>
                                <p className="mt-1 text-xs text-[#8a958b]">{t("votingSlaNote")}</p>
                            </div>
                            <span className="rounded-full bg-[#eadfc8] px-3 py-1 text-[10px] font-black text-[#8a6a1f]">
                                {formatLocalizedDigits(votingPlans.length, locale)}
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                                        <th className="py-3 px-3 text-left">{t("office")}</th>
                                        <th className="py-3 px-3 text-left">{t("plan")}</th>
                                        <th className="py-3 px-3 text-right">{t("hoursOverdue")}</th>
                                        <th className="py-3 px-3 text-right">{t("link")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {votingPlans.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="py-6 text-center text-xs text-[#9aa399]">
                                                {t("noData")}
                                            </td>
                                        </tr>
                                    ) : (
                                        votingPlans.map((p) => (
                                            <tr key={p.id} className="border-b border-[#f0ead9]">
                                                <td className="py-3 px-3 text-[#203026]">{p.officeName}</td>
                                                <td className="py-3 px-3 text-[#203026]">{p.title}</td>
                                                <td className="py-3 px-3 text-right font-black text-[#b42318]">
                                                    {formatLocalizedDigits(Math.round(p.hoursOverdue), locale)}
                                                </td>
                                                <td className="py-3 px-3 text-right">
                                                    <Link
                                                        href={planLink(p.unitId, p.id) as string}
                                                        className="text-xs font-bold text-[#1a5632] underline underline-offset-2 hover:text-[#0b2a19]"
                                                    >
                                                        {t("link")} <ArrowUpRight size={12} className="inline ml-1" />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Section 2: Overdue tasks across offices */}
                    <section className="rounded-2xl border border-[#e6ddc9] bg-white p-6 shadow-sm">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-black tracking-tight">{t("overdueTasksTitle")}</h2>
                                <p className="mt-1 text-xs text-[#8a958b]">{t("overdueTasksNote")}</p>
                            </div>
                            <span className="rounded-full bg-[#eadfc8] px-3 py-1 text-[10px] font-black text-[#8a6a1f]">
                                {formatLocalizedDigits(overdueTasks.length, locale)}
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                                        <th className="py-3 px-3 text-left">{t("office")}</th>
                                        <th className="py-3 px-3 text-left">{t("plan")}</th>
                                        <th className="py-3 px-3 text-left">{t("assignee")}</th>
                                        <th className="py-3 px-3 text-right">{t("daysOverdue")}</th>
                                        <th className="py-3 px-3 text-right">{t("link")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {overdueTasks.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-xs text-[#9aa399]">
                                                {t("noData")}
                                            </td>
                                        </tr>
                                    ) : (
                                        overdueTasks.map((task) => (
                                            <tr key={task.id} className="border-b border-[#f0ead9]">
                                                <td className="py-3 px-3 text-[#203026]">{task.officeName}</td>
                                                <td className="py-3 px-3 text-[#203026]">{task.title}</td>
                                                <td className="py-3 px-3 text-[#203026]">
                                                    {task.assigneeName ?? tCommon("unassigned") ?? "غير محدد"}
                                                </td>
                                                <td className="py-3 px-3 text-right font-black text-[#b42318]">
                                                    {formatLocalizedDigits(Math.round(task.daysOverdue), locale)}
                                                </td>
                                                <td className="py-3 px-3 text-right">
                                                    <Link
                                                        href={taskLink(task.unitId) as string}
                                                        className="text-xs font-bold text-[#1a5632] underline underline-offset-2 hover:text-[#0b2a19]"
                                                    >
                                                        {t("link")} <ArrowUpRight size={12} className="inline ml-1" />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            )}
        </V2Shell>
    );
}
