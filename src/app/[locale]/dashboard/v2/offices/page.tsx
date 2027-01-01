"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel } from "@/components/dashboard/v2-ui";
import { v2Api } from "@/components/dashboard/v2-form";
import { LayoutDashboard, Building2, Users, Wallet, Image, Handshake, Heart, Cpu, CalendarHeart } from "lucide-react";

type OfficeUnit = {
    id: string;
    code: string;
    kind: string;
    nameAr: string;
    nameNl: string | null;
    nameEn: string | null;
    descriptionAr: string;
    subCommittees: string[];
    subTabs: string[];
    icon: string | null;
    displayOrder: number;
    departmentId: string | null;
    isActive: boolean;
};

const OFFICE_ICONS: Record<string, typeof LayoutDashboard> = {
    dept_board: Building2,
    dept_finance: Wallet,
    dept_media: Image,
    dept_org: Handshake,
    dept_org_women: Heart,
    dept_tech: Cpu,
    dept_events: CalendarHeart,
};

export default function OfficesPage() {
    const t = useTranslations("dashboardV2.pages.organization");
    const tRoot = useTranslations("dashboardV2");
    const tp = useTranslations("dashboardV2.pages.organization.offices");
    const locale = useLocale();
    const [offices, setOffices] = useState<OfficeUnit[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadOffices = useCallback(async () => {
        setLoading(true);
        try {
            const data = await v2Api<{ units: OfficeUnit[] }>("/api/organization/units");
            const units: OfficeUnit[] = (data as any)?.units || [];
            setOffices(units.filter((u) => u.kind === "executive"));
        } catch (err: any) {
            setError(err.message || t("failedToLoadOffice"));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        loadOffices();
    }, [loadOffices]);

    const unitTitle = (unit: OfficeUnit) => {
        if (locale === "nl" && unit.nameNl) return unit.nameNl;
        if (locale === "en" && unit.nameEn) return unit.nameEn;
        return unit.nameAr;
    };

    if (error) {
        return (
            <V2Shell active="/dashboard/v2/offices" section={tRoot("breadcrumbOrganization")}>
                <V2Message text={error} error />
            </V2Shell>
        );
    }

    return (
        <V2Shell active="/dashboard/v2/offices" section={tRoot("breadcrumbOrganization")}>
            <V2Intro title={tp("openOfficeWorkspace")} note={t("note")}>
                {loading ? (
                    <V2Message text={t("loading")} />
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {offices.map((office) => {
                            const Icon = OFFICE_ICONS[office.departmentId ?? ""] || Users;
                            return (
                                <V2Panel
                                    key={office.code}
                                    title={unitTitle(office)}
                                    note={office.descriptionAr}
                                >
                                    <div className="flex items-center justify-between mt-4">
                                        <span className="text-[10px] font-bold text-[#1a5632] uppercase tracking-wider">
                                            {office.kind === "governing" ? t("kinds.governing") : t("kinds.executive")}
                                        </span>
                                        <Icon className="w-5 h-5 text-[#1a5632]" />
                                    </div>
                                    <a
                                        href={`/dashboard/v2/offices/${office.code}`}
                                        className="mt-4 block w-full rounded-xl border border-[#e6ddc9] bg-[#fdfcf9] px-3 py-2 text-[11px] font-bold text-[#1a5632] hover:bg-[#f5ecd6] transition-colors text-center"
                                    >
                                        {tp("openOfficeWorkspace")}
                                    </a>
                                </V2Panel>
                            );
                        })}
                    </div>
                )}
            </V2Intro>
        </V2Shell>
    );
}
