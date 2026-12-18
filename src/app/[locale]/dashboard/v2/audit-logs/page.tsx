"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import { v2Api } from "@/components/dashboard/v2-form";
import { RefreshCw, Search } from "lucide-react";

type AuditEntry = {
  id: string;
  action: string;
  targetTable?: string | null;
  targetId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  user?: { id: string; name?: string | null; email?: string | null; roleLevel?: number } | null;
};

type ServiceUsageEntry = {
  id: string;
  serviceSlug: string;
  usedAt: string;
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
    membershipType?: string;
    freeUsesCount?: number;
  } | null;
};

export default function V2AuditLogsPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.auditLogs");
  const tsq = useTranslations("serviceQuota");
  const locale = useLocale();

  const [tab, setTab] = useState<"audit" | "usage">("audit");
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [usageLogs, setUsageLogs] = useState<ServiceUsageEntry[]>([]);
  const [usageSummary, setUsageSummary] = useState<{ serviceSlug: string; count: number }[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      if (tab === "audit") {
        const qs = actionFilter.trim() ? `?action=${encodeURIComponent(actionFilter.trim())}` : "";
        const data = await v2Api<{ logs?: AuditEntry[] }>(`/api/audit-logs${qs}`);
        setLogs(data.logs ?? []);
      } else {
        const params = new URLSearchParams({ scope: "admin" });
        if (serviceFilter.trim()) params.set("serviceSlug", serviceFilter.trim());
        const data = await v2Api<{
          logs?: ServiceUsageEntry[];
          summary?: { serviceSlug: string; count: number }[];
        }>(`/api/services/usage?${params.toString()}`);
        setUsageLogs(data.logs ?? []);
        setUsageSummary(data.summary ?? []);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [tab, actionFilter, serviceFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <V2Shell active="/dashboard/v2/audit-logs" section={t("breadcrumbAuditLogs")}>
      <V2Intro
        title={tab === "audit" ? tp("title") : tsq("usageLogsTitle")}
        note={tab === "audit" ? tp("note") : tsq("usageLogsSubtitle")}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[#e6ddc9] bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setTab("audit")}
              className={`rounded-lg px-3 py-1.5 text-xs font-black transition-colors ${tab === "audit" ? "bg-[#1a5632] text-white" : "text-[#6f7a70] hover:text-[#203026]"
                }`}
            >
              {tp("title")}
            </button>
            <button
              type="button"
              onClick={() => setTab("usage")}
              className={`rounded-lg px-3 py-1.5 text-xs font-black transition-colors ${tab === "usage" ? "bg-[#1a5632] text-white" : "text-[#6f7a70] hover:text-[#203026]"
                }`}
            >
              {tsq("usageLogsTitle")}
            </button>
          </div>

          {tab === "audit" ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#e6ddc9] bg-white px-3 py-2 shadow-sm">
              <Search size={15} className="text-[#8a6a1f]" />
              <input
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                placeholder={tp("filterPlaceholder")}
                className="w-40 bg-transparent text-xs outline-none"
              />
            </div>
          ) : (
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-2 text-xs font-bold text-[#203026] shadow-sm"
            >
              <option value="">{tsq("allServices")}</option>
              {usageSummary.map((item) => (
                <option key={item.serviceSlug} value={item.serviceSlug}>
                  {item.serviceSlug} ({formatLocalizedDigits(item.count, locale)})
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => void load()}
            title={t("retry")}
            aria-label={t("retry")}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </V2Intro>

      {error ? (
        <V2Message text={t("error")} error />
      ) : loading ? (
        <V2Message text={t("loading")} />
      ) : tab === "usage" ? (
        <V2Panel>
          {usageSummary.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {usageSummary.map((item) => (
                <V2Pill key={item.serviceSlug} tone="good">
                  {item.serviceSlug}: {formatLocalizedDigits(item.count, locale)}
                </V2Pill>
              ))}
            </div>
          )}
          {usageLogs.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9aa399]">{tsq("noLogs")}</p>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                    <th className="py-2.5 text-start">{tsq("usedAtColumn")}</th>
                    <th className="py-2.5 text-start">{tp("actor")}</th>
                    <th className="py-2.5 text-start">{tsq("serviceColumn")}</th>
                    <th className="py-2.5 text-start">{tsq("membershipColumn")}</th>
                  </tr>
                </thead>
                <tbody>
                  {usageLogs.map((uLog) => (
                    <tr key={uLog.id} className="border-b border-[#f0ead9]">
                      <td className="py-3 tabular-nums text-[#8a958b]">
                        {formatLocalizedDigits(uLog.usedAt.replace("T", " ").slice(0, 16), locale)}
                      </td>
                      <td className="py-3 font-bold text-[#203026]">
                        {uLog.user?.name || uLog.user?.email || "—"}
                      </td>
                      <td className="py-3">
                        <V2Pill tone="neutral">{uLog.serviceSlug}</V2Pill>
                      </td>
                      <td className="py-3 text-[#6f7a70]">
                        {uLog.user?.membershipType || "free_trial"} ·{" "}
                        {formatLocalizedDigits(`${uLog.user?.freeUsesCount ?? 0}/3`, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </V2Panel>
      ) : (
        <V2Panel>
          {logs.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9aa399]">{tp("empty")}</p>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                    <th className="py-2.5 text-start">{tp("timestamp")}</th>
                    <th className="py-2.5 text-start">{tp("actor")}</th>
                    <th className="py-2.5 text-start">{tp("action")}</th>
                    <th className="py-2.5 text-start">{tp("target")}</th>
                    <th className="py-2.5 text-start">{tp("details")}</th>
                    <th className="py-2.5 text-start">{tp("ipAddress")}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b border-[#f0ead9]">
                      <td className="py-3 tabular-nums text-[#8a958b]">
                        {formatLocalizedDigits(log.createdAt.replace("T", " ").slice(0, 16), locale)}
                      </td>
                      <td className="py-3 font-bold text-[#203026]">
                        {log.user?.name || log.user?.email || "—"}
                      </td>
                      <td className="py-3">
                        <V2Pill tone="neutral">{log.action}</V2Pill>
                      </td>
                      <td className="py-3 text-[#6f7a70]" dir="ltr">
                        {log.targetTable ? `${log.targetTable}${log.targetId ? `#${log.targetId.slice(0, 8)}` : ""}` : "—"}
                      </td>
                      <td className="max-w-xs truncate py-3 text-[#6f7a70]">
                        {log.details || "—"}
                      </td>
                      <td className="py-3 tabular-nums text-[#8a958b]" dir="ltr">
                        {log.ipAddress || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </V2Panel>
      )}
    </V2Shell>
  );
}
