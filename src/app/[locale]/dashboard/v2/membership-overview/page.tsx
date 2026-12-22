"use client";

import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Panel, V2Pill, V2Message } from "@/components/dashboard/v2-ui";
import { Link } from "@/i18n/routing";

export default function MembershipOverviewPage() {
    const t = useTranslations("dashboardV2");
    const tp = useTranslations("dashboardV2.pages.membershipOverview");
    const locale = useLocale();
    const isRtl = locale === "ar";

    return (
        <V2Shell active="/dashboard/v2/membership-overview" section={t("breadcrumbMembershipOverview")}>
            <V2Intro title={tp("title")} note={tp("note")} />

            <V2Panel title={tp("panelUsers.title")}>
                <V2Message text={tp("panelUsers.description")} />
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e6ddc9] bg-white p-4">
                        <p className="text-xs font-bold text-[#1a5632]">{tp("panelUsers.item1.label")}</p>
                        <p className="text-sm text-[#6f7a70]">{tp("panelUsers.item1.desc")}</p>
                    </div>
                    <div className="rounded-xl border border-[#e6ddc9] bg-white p-4">
                        <p className="text-xs font-bold text-[#1a5632]">{tp("panelUsers.item2.label")}</p>
                        <p className="text-sm text-[#6f7a70]">{tp("panelUsers.item2.desc")}</p>
                    </div>
                    <div className="rounded-xl border border-[#e6ddc9] bg-white p-4">
                        <p className="text-xs font-bold text-[#1a5632]">{tp("panelUsers.item3.label")}</p>
                        <p className="text-sm text-[#6f7a70]">{tp("panelUsers.item3.desc")}</p>
                    </div>
                    <div className="rounded-xl border border-[#e6ddc9] bg-white p-4">
                        <p className="text-xs font-bold text-[#1a5632]">{tp("panelUsers.item4.label")}</p>
                        <p className="text-sm text-[#6f7a70]">{tp("panelUsers.item4.desc")}</p>
                    </div>
                </div>
                <div className="mt-4 flex items-center gap-2">
                    <V2Pill tone="neutral">{tp("panelUsers.legendUser")}</V2Pill>
                    <V2Pill tone="warn">{tp("panelUsers.legendPending")}</V2Pill>
                    <V2Pill tone="good">{tp("panelUsers.legendApproved")}</V2Pill>
                </div>
            </V2Panel>

            <V2Panel title={tp("panelMembers.title")}>
                <V2Message text={tp("panelMembers.description")} />
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                                <th className="py-2.5 text-right">{tp("table.type")}</th>
                                <th className="py-2.5 text-right">{tp("table.createdBy")}</th>
                                <th className="py-2.5 text-right">{tp("table.status")}</th>
                                <th className="py-2.5 text-right">{tp("table.action")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-b border-[#f0ead9]">
                                <td className="py-3.5">
                                    <span className="flex items-center gap-1.5">
                                        <V2Pill tone="neutral">{tp("table.rowUser.label")}</V2Pill>
                                    </span>
                                </td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowUser.createdBy")}</td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowUser.status")}</td>
                                <td className="py-3.5">
                                    <Link
                                        href={`/${locale}/dashboard/v2/users`}
                                        className="text-[#1a5632] hover:underline text-xs font-semibold"
                                    >
                                        {tp("table.rowUser.manage")}
                                    </Link>
                                </td>
                            </tr>
                            <tr className="border-b border-[#f0ead9]">
                                <td className="py-3.5">
                                    <span className="flex items-center gap-1.5">
                                        <V2Pill tone="warn">{tp("table.rowPending.label")}</V2Pill>
                                    </span>
                                </td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowPending.createdBy")}</td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowPending.status")}</td>
                                <td className="py-3.5">
                                    <Link
                                        href={`/${locale}/dashboard/v2/members`}
                                        className="text-[#1a5632] hover:underline text-xs font-semibold"
                                    >
                                        {tp("table.rowPending.manage")}
                                    </Link>
                                </td>
                            </tr>
                            <tr className="border-b border-[#f0ead9]">
                                <td className="py-3.5">
                                    <span className="flex items-center gap-1.5">
                                        <V2Pill tone="good">{tp("table.rowApproved.label")}</V2Pill>
                                    </span>
                                </td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowApproved.createdBy")}</td>
                                <td className="py-3.5 text-[#6f7a70]">{tp("table.rowApproved.status")}</td>
                                <td className="py-3.5">
                                    <Link
                                        href={`/${locale}/dashboard/v2/members`}
                                        className="text-[#1a5632] hover:underline text-xs font-semibold"
                                    >
                                        {tp("table.rowApproved.manage")}
                                    </Link>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </V2Panel>
        </V2Shell>
    );
}
