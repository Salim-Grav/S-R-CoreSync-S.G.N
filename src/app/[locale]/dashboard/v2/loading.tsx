"use client";

import { useTranslations } from "next-intl";
import { V2Panel } from "@/components/dashboard/v2-ui";

export default function DashboardV2Loading() {
    const t = useTranslations("dashboardV2");

    return (
        <V2Panel title={t("breadcrumbOverview")} note={t("loading")}>
            <div className="space-y-6">
                {/* Skeleton KPI cards */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="rounded-2xl border border-border bg-card p-5 animate-pulse">
                            <div className="h-9 w-9 rounded-xl bg-muted" />
                            <div className="mt-4 h-3 w-24 rounded-full bg-muted" />
                            <div className="mt-1 h-8 w-32 rounded-full bg-muted" />
                            <div className="mt-3 border-t border-border pt-3">
                                <div className="h-4 w-24 rounded-full bg-muted" />
                            </div>
                        </div>
                    ))}
                </div>

                {/* Skeleton activity chart */}
                <div className="rounded-2xl border border-border bg-card p-6 lg:col-span-2 animate-pulse">
                    <div className="h-4 w-24 rounded-full bg-muted mb-4" />
                    <div className="h-36 flex items-end justify-between gap-2">
                        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                            <div key={i} className="flex h-full flex-1 flex-col justify-end gap-2">
                                <div className="w-3 rounded-t-md bg-muted" style={{ height: "60%" }} />
                                <span className="text-center text-[9px] text-muted-foreground">12/01</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Skeleton system info */}
                <div className="rounded-2xl border border-border bg-card p-6 animate-pulse">
                    <div className="h-4 w-32 rounded-full bg-muted mb-5" />
                    <ul className="divide-y divide-border">
                        {[1, 2, 3].map((i) => (
                            <li key={i} className="flex items-center justify-between py-3 text-sm">
                                <span className="flex items-center gap-2 text-muted-foreground">
                                    <span className="h-4 w-4 rounded-full bg-muted" />
                                    <span className="h-4 w-24 rounded-full bg-muted" />
                                </span>
                                <span className="h-4 w-20 rounded-full bg-muted" />
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </V2Panel>
    );
}
