"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { formatLocalizedDigits } from "@/lib/language-guard";
import {
    FileText, Clock, RefreshCw, Bell, Users, CheckCircle2, AlertCircle, BarChart3,
} from "lucide-react";

interface WeeklyReport {
    id: string;
    title: string;
    summary: string;
    metricsJson: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    unit: { id: string; code: string; nameAr: string; nameNl: string; nameEn: string } | null;
    generatedBy: { id: string; name: string | null; email: string | null } | null;
}

export default function WeeklyReportsPage() {
    const t = useTranslations("dashboardV2");
    const locale = useLocale();
    const isRtl = locale === "ar";

    const [reports, setReports] = useState<WeeklyReport[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [unitFilter, setUnitFilter] = useState<string | null>(null);

    useEffect(() => {
        async function load() {
            try {
                setLoading(true);
                const url = unitFilter
                    ? `/api/reports/weekly?unitId=${encodeURIComponent(unitFilter)}`
                    : "/api/reports/weekly";
                const res = await fetch(url, { cache: "no-store" });
                if (!res.ok) throw new Error("فشل في جلب التقارير");
                const data = await res.json();
                setReports(data.reports || []);
            } catch (err) {
                setError(err instanceof Error ? err.message : "خطأ غير معروف");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [unitFilter]);

    const handleGenerate = async () => {
        try {
            const res = await fetch("/api/reports/weekly", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: `التقرير الأسبوعي - ${new Date().toLocaleDateString("ar-SY-u-nu-latn")}`,
                    summary: "تقرير أسبوعي تلقائي تم إنشاؤه عبر لوحة التحكم V2.",
                    metricsJson: "{}",
                    sendNotification: true,
                }),
            });
            if (!res.ok) throw new Error("فشل في إنشاء التقرير");
            const data = await res.json();
            setReports([data.report, ...reports]);
        } catch (err) {
            setError(err instanceof Error ? err.message : "فشل في إنشاء التقرير");
        }
    };

    const handleRefresh = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/reports/weekly", { cache: "no-store" });
            const data = await res.json();
            setReports(data.reports || []);
        } finally {
            setLoading(false);
        }
    };

    const statusLabel = (status: string) => {
        switch (status) {
            case "generated": return t("pages.reports.status.generated") || "تم الإنشاء";
            case "reviewed": return t("pages.reports.status.reviewed") || "تم المراجعة";
            case "sent": return t("pages.reports.status.sent") || "تم الإرسال";
            default: return status;
        }
    };

    const statusColor = (status: string) => {
        switch (status) {
            case "generated": return "bg-blue-100 text-blue-800";
            case "reviewed": return "bg-green-100 text-green-800";
            case "sent": return "bg-emerald-100 text-emerald-800";
            default: return "bg-slate-100 text-slate-600";
        }
    };

    return (
        <V2Shell active="/dashboard/v2/reports/weekly" section={t("pages.reports.title") || "التقارير الأسبوعية"}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl font-bold text-foreground">{t("pages.reports.title") || "التقارير الأسبوعية"}</h1>
                    <p className="text-sm text-muted-foreground">
                        {t("pages.reports.subtitle") || "عرض وإنشاء التقارير الأسبوعية لأداء المكاتب التنظيمية"}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleGenerate}
                        disabled={loading}
                        className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                        <FileText size={16} />
                        {t("pages.reports.generate") || "إنشاء تقرير جديد"}
                    </button>
                    <button
                        onClick={handleRefresh}
                        disabled={loading}
                        className="rounded-xl border border-border px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent transition-colors disabled:opacity-50"
                    >
                        <RefreshCw size={16} />
                    </button>
                </div>
            </div>

            {error && (
                <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 text-sm">
                    <AlertCircle size={18} className="mr-2" />
                    {error}
                </div>
            )}

            <div className="rounded-xl border border-border bg-white">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <h2 className="text-sm font-semibold text-foreground">
                        {t("pages.reports.list") || "قائمة التقارير"}
                    </h2>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                            {t("pages.reports.filter") || "تصفية حسب المكتب"}
                        </span>
                        <select
                            value={unitFilter || ""}
                            onChange={(e) => setUnitFilter(e.target.value || null)}
                            className="rounded border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary"
                        >
                            <option value="">{t("pages.reports.allUnits") || "جميع المكاتب"}</option>
                            {reports.map((r) => r.unit).filter(Boolean).map((u) => (
                                <option key={u!.id} value={u!.id}>{u!.nameAr}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border bg-slate-50/50">
                                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                                    {t("pages.reports.columns.title") || "العنوان"}
                                </th>
                                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                                    {t("pages.reports.columns.office") || "المكتب"}
                                </th>
                                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                                    {t("pages.reports.columns.status") || "الحالة"}
                                </th>
                                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                                    {t("pages.reports.columns.date") || "التاريخ"}
                                </th>
                                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                                    {t("pages.reports.columns.generatedBy") || "أنشأه"}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                                        <Clock size={20} className="mr-2 animate-spin" />
                                        {t("pages.reports.loading") || "جاري التحميل..."}
                                    </td>
                                </tr>
                            ) : reports.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                                        <FileText size={24} className="mx-auto mb-2 opacity-50" />
                                        <p>{t("pages.reports.noReports") || "لا توجد تقارير أسبوعية بعد"}</p>
                                    </td>
                                </tr>
                            ) : (
                                reports.map((report) => (
                                    <tr key={report.id} className="border-b border-border hover:bg-slate-50/50 transition-colors">
                                        <td className="px-4 py-3">
                                            <div className="font-medium text-foreground">{report.title}</div>
                                            <div className="text-xs text-muted-foreground truncate max-w-xs">
                                                {report.summary || t("pages.reports.noSummary") || "بدون ملخص"}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            {report.unit ? (
                                                <div className="flex items-center gap-2">
                                                    <Users size={14} className="text-muted-foreground" />
                                                    <span className="text-sm text-foreground">{report.unit.nameAr}</span>
                                                </div>
                                            ) : (
                                                <span className="text-sm text-muted-foreground">{t("pages.reports.systemReport") || "تقرير نظام عام"}</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${statusColor(report.status)}`}>
                                                {statusLabel(report.status)}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-sm text-foreground">
                                            {formatLocalizedDigits(
                                                new Intl.DateTimeFormat(
                                                    locale === "ar" ? "ar-SY-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-GB",
                                                    { day: "numeric", month: "short", year: "numeric" }
                                                ).format(new Date(report.createdAt)),
                                                locale
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-foreground">
                                            {report.generatedBy?.name || report.generatedBy?.email || t("pages.reports.system") || "النظام"}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="mt-6 rounded-xl border border-border bg-white p-6">
                <h3 className="text-sm font-semibold text-foreground mb-3">
                    <BarChart3 size={16} className="mr-2" />
                    {t("pages.reports.metrics") || "مقاييس الأداء"}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-border p-4">
                        <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("pages.reports.metrics.totalReports") || "إجمالي التقارير"}
                        </div>
                        <div className="text-2xl font-bold text-foreground mt-1">
                            {formatLocalizedDigits(String(reports.length), locale)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-border p-4">
                        <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("pages.reports.metrics.generated") || "تم الإنشاء"}
                        </div>
                        <div className="text-2xl font-bold text-blue-600 mt-1">
                            {formatLocalizedDigits(String(reports.filter((r) => r.status === "generated").length), locale)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-border p-4">
                        <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("pages.reports.metrics.reviewed") || "تم المراجعة"}
                        </div>
                        <div className="text-2xl font-bold text-green-600 mt-1">
                            {formatLocalizedDigits(String(reports.filter((r) => r.status === "reviewed").length), locale)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-border p-4">
                        <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("pages.reports.metrics.sent") || "تم الإرسال"}
                        </div>
                        <div className="text-2xl font-bold text-emerald-600 mt-1">
                            {formatLocalizedDigits(String(reports.filter((r) => r.status === "sent").length), locale)}
                        </div>
                    </div>
                </div>
            </div>
        </V2Shell>
    );
}
