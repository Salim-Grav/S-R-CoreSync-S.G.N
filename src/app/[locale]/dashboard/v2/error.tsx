"use client";

import { useTranslations } from "next-intl";
import { V2Message } from "@/components/dashboard/v2-ui";
import { RefreshCw } from "lucide-react";

export default function DashboardV2Error({ error, reset }: { error: Error; reset: () => void }) {
    const t = useTranslations("dashboardV2");

    return (
        <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
            <V2Message text={t("errorOccurred")} error />
            <div className="flex flex-col items-center gap-3 mt-6">
                <RefreshCw size={24} className="text-destructive animate-spin" />
                <h2 className="text-lg font-bold text-destructive">{t("error")}</h2>
                <p className="text-sm text-muted-foreground max-w-sm">
                    {error.message ?? t("errorOccurred")}
                </p>
                <button
                    onClick={() => reset()}
                    className="mt-4 rounded-xl border border-destructive/20 px-4 py-2 text-sm font-bold text-destructive hover:bg-destructive/5 transition-colors"
                >
                    <RefreshCw size={14} className="mr-2" />
                    {t("retry")}
                </button>
            </div>
        </div>
    );
}
