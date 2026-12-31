"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits, hasArabicCharacters, isPureLocaleText } from "@/lib/language-guard";
import { membershipState, isMembershipPlan } from "@/lib/membership";
import { isAdmin } from "@/lib/auth-helpers";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import { V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, v2Api, v2InputClass } from "@/components/dashboard/v2-form";
import {
  Check, ChevronLeft, ChevronRight, Download, History, Mail, Pencil, RefreshCw, Search, Shield, Trash2, Upload, X, Send, Link,
} from "lucide-react";
import { InvitationDialog } from "@/components/dashboard/invitation-dialog";

const PAGE_SIZE = 50;

type StatusFilter = "all" | "pending" | "accepted" | "rejected";

type Member = {
  id: string;
  memberNumber?: number | null;
  nameAr?: string | null;
  nameNl?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  originCity?: string | null;
  nlProvincie?: string | null;
  nlCity?: string | null;
  status?: string | null;
  encryptedIdCard?: string | null;
  plan?: string | null;
  membershipExpiresAt?: string | null;
  user?: {
    id?: string | null;
    membershipNumber?: string | null;
    provinceCode?: string | null;
    status?: string | null;
  } | null;
  createdAt: string;
};

type IdentityReview = { outcome: string; confidence: string; reason: string };

type MemberEdit = {
  nameAr: string;
  nameNl: string;
  email: string;
  whatsapp: string;
  originCity: string;
  nlCity: string;
  plan: string;
  membershipExpiresAt: string;
};

type MembersResponse = { members: Member[]; total: number };

function statusInfo(status: string | null | undefined) {
  const value = (status ?? "").toLowerCase();
  if (/approved|active|accepted/.test(value)) return { key: "approved", tone: "good" as const };
  if (/pending|waiting|new/.test(value)) return { key: "pending", tone: "warn" as const };
  if (/rejected|declined|banned/.test(value)) return { key: "rejected", tone: "bad" as const };
  return { key: "other", tone: "neutral" as const };
}

export default function V2MembersPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.members");
  const tpPlan = useTranslations("paidMembership");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { data: session } = useSession();

  const [members, setMembers] = useState<Member[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastNotice, setBroadcastNotice] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [identityMember, setIdentityMember] = useState<Member | null>(null);
  const [identityReview, setIdentityReview] = useState<IdentityReview | null>(null);
  const [identityId, setIdentityId] = useState("");
  const [identityBusy, setIdentityBusy] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [identityDecided, setIdentityDecided] = useState("");
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editForm, setEditForm] = useState<MemberEdit>({
    nameAr: "", nameNl: "", email: "", whatsapp: "", originCity: "", nlCity: "",
    plan: "", membershipExpiresAt: "",
  });
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [editDone, setEditDone] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportDone, setExportDone] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    setErrorMessage("");
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/members?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }
      const data: MembersResponse = await res.json();
      setMembers(data.members ?? []);
      setTotal(data.total ?? 0);
      setSelected([]);
    } catch (e: any) {
      setError(true);
      setErrorMessage(e.message || t("error"));
    } finally {
      setLoading(false);
    }
  }, [offset, search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(member: Member, status: "accepted" | "rejected") {
    setBusy(true);
    try {
      await v2Api(`/api/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (e: any) {
      setError(true);
      setErrorMessage(e.message || t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function deleteMember(member: Member) {
    if (!window.confirm(t("confirmDeleteFinal"))) return;
    setBusy(true);
    try {
      await v2Api(`/api/members/${member.id}`, { method: "DELETE" });
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setSelected((prev) => prev.filter((id) => id !== member.id));
    } catch (e: any) {
      setError(true);
      setErrorMessage(e.message || t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function applyBatch(status: "accepted" | "rejected") {
    if (selected.length === 0) return;
    const count = selected.length;
    setBusy(true);
    try {
      await v2Api("/api/members/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selected, action: "status", status }),
      });
      setNotice(tp("batchDone", { count: formatLocalizedDigits(count, locale) }));
      await load();
    } catch (e: any) {
      setError(true);
      setErrorMessage(e.message || t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!importFile) return;
    setImportBusy(true);
    setImportError("");
    setImportResult(null);
    try {
      const body = new FormData();
      body.append("file", importFile);
      const result = await v2Api<{ imported?: number; skipped?: number }>("/api/members/import", {
        method: "POST",
        body,
      });
      setImportResult({ imported: result.imported ?? 0, skipped: result.skipped ?? 0 });
      setImportFile(null);
      await load();
    } catch (e) {
      setImportError(e instanceof Error ? e.message : t("error"));
    } finally {
      setImportBusy(false);
    }
  }

  async function exportCsv() {
    if (!isAdmin(session?.user?.role, session?.user?.roleLevel)) {
      setExportError(t("error"));
      return;
    }
    setExportBusy(true);
    setExportError("");
    setExportDone("");
    try {
      const params = new URLSearchParams({ limit: "10000", offset: "0" });
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/members/export-csv?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `members-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportDone(tp("exportDone"));
    } catch (e) {
      setExportError(e instanceof Error ? e.message : t("error"));
    } finally {
      setExportBusy(false);
    }
  }

  function openImport() {
    setImportFile(null);
    setImportError("");
    setImportResult(null);
    setImportOpen(true);
  }

  function openBroadcast() {
    setBroadcastSubject("");
    setBroadcastMessage("");
    setBroadcastNotice("");
    setBroadcastOpen(true);
  }

  async function sendBroadcast() {
    if (!broadcastSubject.trim() || !broadcastMessage.trim()) return;
    setBroadcastBusy(true);
    setBroadcastNotice("");
    try {
      const result = await v2Api<{ sent: number; total: number }>("/api/members/email-broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statusFilter === "all" ? "all" : statusFilter,
          subject: broadcastSubject.trim(),
          message: broadcastMessage.trim(),
        }),
      });
      setBroadcastNotice(tp("sentDone", {
        sent: formatLocalizedDigits(result.sent, locale),
        total: formatLocalizedDigits(result.total, locale),
      }));
    } catch (e) {
      setBroadcastNotice(e instanceof Error ? e.message : t("error"));
    } finally {
      setBroadcastBusy(false);
    }
  }

  async function openActivity() {
    setActivityOpen(true);
    setActivityLoading(true);
    try {
      setActivityLogs(await v2Api<any[]>("/api/members/activity?limit=50"));
    } catch {
      setActivityLogs([]);
    } finally {
      setActivityLoading(false);
    }
  }

  async function openIdentity(member: Member) {
    setIdentityMember(member);
    setIdentityReview(null);
    setIdentityId("");
    setIdentityError("");
    setIdentityDecided("");
    setIdentityBusy(true);
    try {
      const result = await v2Api<{ review: IdentityReview; suggestionId: string }>("/api/ai/identity-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id }),
      });
      const review = result.review;
      setIdentityReview({
        outcome: isPureLocaleText(review.outcome, locale) ? review.outcome : "",
        confidence: isPureLocaleText(review.confidence, locale) ? review.confidence : "",
        reason: isPureLocaleText(review.reason, locale) ? review.reason : "",
      });
      setIdentityId(result.suggestionId);
    } catch (e) {
      setIdentityError(e instanceof Error ? e.message : t("error"));
    } finally {
      setIdentityBusy(false);
    }
  }

  async function decideIdentity(decision: "confirmed" | "rejected") {
    if (!identityId || identityBusy) return;
    setIdentityBusy(true);
    setIdentityError("");
    try {
      await v2Api(`/api/ai/identity-review/${encodeURIComponent(identityId)}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      setIdentityDecided(tp("identityDecided"));
    } catch (e) {
      setIdentityError(e instanceof Error ? e.message : t("error"));
    } finally {
      setIdentityBusy(false);
    }
  }

  function openEditMember(member: Member) {
    setEditForm({
      nameAr: member.nameAr || "",
      nameNl: member.nameNl || "",
      email: member.email || "",
      whatsapp: member.whatsapp || "",
      originCity: member.originCity || "",
      nlCity: member.nlCity || "",
      plan: member.plan || "",
      membershipExpiresAt: member.membershipExpiresAt ? String(member.membershipExpiresAt).slice(0, 10) : "",
    });
    setEditError("");
    setEditDone("");
    setEditingMember(member);
  }

  async function saveMember(event: FormEvent) {
    event.preventDefault();
    if (!editingMember) return;
    setEditBusy(true);
    setEditError("");
    const payload: Record<string, string | null> = {
      email: editForm.email.trim(),
      whatsapp: editForm.whatsapp.trim(),
    };
    // حقل الاسم/المدينة الموافق للغة فقط — منع ظهور نص عربي في /en و/nl.
    if (locale === "ar") {
      payload.nameAr = editForm.nameAr.trim();
      payload.originCity = editForm.originCity.trim();
    } else {
      payload.nameNl = editForm.nameNl.trim();
      payload.nlCity = editForm.nlCity.trim();
    }
    // Membership: only sent when the admin actually changed it, so a normal
    // profile edit never resets the start date of an active plan.
    const originalPlan = editingMember.plan || "";
    const originalExpiry = editingMember.membershipExpiresAt
      ? String(editingMember.membershipExpiresAt).slice(0, 10)
      : "";
    if (editForm.plan !== originalPlan || editForm.membershipExpiresAt !== originalExpiry) {
      payload.plan = editForm.plan || "none";
      payload.membershipExpiresAt = editForm.membershipExpiresAt || null;
    }
    try {
      await v2Api(`/api/members/${encodeURIComponent(editingMember.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setEditDone(tp("editDone"));
      setEditingMember(null);
      await load();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : t("error"));
    } finally {
      setEditBusy(false);
    }
  }

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  const allOnPageSelected = members.length > 0 && members.every((member) => selected.includes(member.id));

  function toggleAll() {
    setSelected(allOnPageSelected ? [] : members.map((member) => member.id));
  }

  function changeFilter(value: StatusFilter) {
    setStatusFilter(value);
    setOffset(0);
    setNotice("");
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <V2Shell active="/dashboard/v2/members" section={t("breadcrumbMembers")}>
      <V2Intro title={tp("title")} note={tp("note")}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#e6ddc9] bg-white px-3 py-2 shadow-sm">
            <Search size={15} className="text-[#8a6a1f]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tp("searchPlaceholder")}
              className="w-36 bg-transparent text-xs outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => changeFilter(e.target.value as StatusFilter)}
            aria-label={tp("filterLabel")}
            title={tp("filterLabel")}
            className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-2 text-xs font-bold text-[#1a5632] shadow-sm outline-none"
          >
            <option value="all">{tp("filterAll")}</option>
            <option value="pending">{tp("filterPending")}</option>
            <option value="accepted">{tp("filterAccepted")}</option>
            <option value="rejected">{tp("filterRejected")}</option>
          </select>
          <button
            type="button"
            onClick={openBroadcast}
            title={tp("broadcast")}
            aria-label={tp("broadcast")}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
          >
            <Mail size={15} />
          </button>
          <button
            type="button"
            onClick={() => void openActivity()}
            title={tp("activity")}
            aria-label={tp("activity")}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
          >
            <History size={15} />
          </button>
          {session?.user && isAdmin(session.user.role, session.user.roleLevel) && (
            <button
              type="button"
              onClick={() => void exportCsv()}
              disabled={exportBusy}
              title={tp("exportCsv")}
              aria-label={tp("exportCsv")}
              className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6] disabled:opacity-50"
            >
              <Download size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={openImport}
            title={tp("import")}
            aria-label={tp("import")}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
          >
            <Upload size={15} />
          </button>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            title={tp("inviteQuick") || "دعوة وتواصل سريع"}
            aria-label={tp("inviteQuick") || "دعوة وتواصل سريع"}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#1a5632] shadow-sm hover:bg-[#f5ecd6]"
          >
            <Send size={15} />
          </button>
          <button
            type="button"
            onClick={() => void load()}
            title={t("retry")}
            aria-label={t("retry")}
            className="rounded-xl border border-[#e6ddc9] bg-white p-2 text-[#6f7a70] shadow-sm hover:bg-[#f5ecd6]"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </V2Intro>

      {notice && (
        <div className="mb-4 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-4 py-2.5 text-xs font-bold text-[#1a5632]">
          {notice}
        </div>
      )}

      {error ? (
        <V2Message text={errorMessage || t("error")} error />
      ) : loading ? (
        <V2Message text={t("loading")} />
      ) : (
        <V2Panel>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-black text-[#1a5632]">
              {tp("total")}: {formatLocalizedDigits(total.toLocaleString(), locale)}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {selected.length > 0 && (
                <>
                  <span className="text-[11px] font-bold text-[#8a6a1f]">
                    {tp("selectedCount", { count: formatLocalizedDigits(selected.length, locale) })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelected([])}
                    className="rounded-lg border border-[#e6ddc9] px-2 py-1 text-[11px] font-bold text-[#6f7a70] hover:bg-[#f5ecd6]"
                  >
                    {tp("clearSelection")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyBatch("accepted")}
                    className="rounded-lg border border-[#d8e6d9] bg-[#f1f8f1] px-2 py-1 text-[11px] font-bold text-[#1a5632] disabled:opacity-50"
                  >
                    {tp("approveSelected")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyBatch("rejected")}
                    className="rounded-lg border border-[#f2c9c4] bg-[#fbe9e7] px-2 py-1 text-[11px] font-bold text-[#b42318] disabled:opacity-50"
                  >
                    {tp("rejectSelected")}
                  </button>
                </>
              )}
            </div>
          </div>

          {members.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9aa399]">{tp("empty")}</p>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                    <th className="py-2.5 text-right">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleAll}
                        aria-label={tp("selectAll")}
                        title={tp("selectAll")}
                        className="h-3.5 w-3.5 accent-[#1a5632]"
                      />
                    </th>
                    <th className="py-2.5 text-right">{tp("table.membershipNumber")}</th>
                    <th className="py-2.5 text-right">{tp("table.name")}</th>
                    <th className="py-2.5 text-right">{tp("table.city")}</th>
                    <th className="py-2.5 text-right">{tp("table.status")}</th>
                    <th className="py-2.5 text-right">{tp("table.contact")}</th>
                    <th className="py-2.5 text-right">{tp("table.joined")}</th>
                    <th className="py-2.5 text-right">{tp("table.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => {
                    const info = statusInfo(member.status);
                    const name = locale === "ar" ? member.nameAr || member.nameNl : member.nameNl || member.nameAr;
                    const city = locale === "ar" ? member.originCity || member.nlCity : member.nlCity || member.originCity;
                    return (
                      <tr key={member.id} className="border-b border-[#f0ead9]">
                        <td className="py-3.5">
                          <input
                            type="checkbox"
                            checked={selected.includes(member.id)}
                            onChange={() => toggle(member.id)}
                            aria-label={name || member.id}
                            className="h-3.5 w-3.5 accent-[#1a5632]"
                          />
                        </td>
                        <td className="py-3.5 text-xs font-mono font-bold text-[#1a5632]">
                          {member.user?.membershipNumber
                            ? formatLocalizedDigits(member.user.membershipNumber, locale)
                            : member.memberNumber
                              ? formatLocalizedDigits(`SGN-${String(member.memberNumber).padStart(4, "0")}`, locale)
                              : "—"}
                        </td>
                        <td className="py-3.5 font-bold text-slate-100">{name || "—"}</td>
                        <td className="py-3.5 text-[#6f7a70]">
                          <span>{city || "—"}</span>
                          {member.user?.provinceCode && (
                            <span className="ms-1.5 inline-block rounded bg-[#f5ecd6] px-1.5 py-0.5 text-[10px] font-bold text-[#6b5417]">
                              {member.user.provinceCode}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <V2Pill tone={info.tone}>{tp(`status.${info.key}`)}</V2Pill>
                            {isMembershipPlan(member.plan) && (
                              <V2Pill tone={membershipState(member) === "active" ? "good" : "neutral"}>
                                {tpPlan(`plans.${member.plan}`)}
                              </V2Pill>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 text-xs text-[#6f7a70]">{member.email || member.whatsapp || "—"}</td>
                        <td className="py-3.5 text-xs tabular-nums text-[#8a958b]">
                          {formatLocalizedDigits(member.createdAt.slice(0, 10), locale)}
                        </td>
                        <td className="py-3.5">
                          <div className="flex items-center gap-1.5">
                            <V2IconButton
                              label={tp("edit")}
                              onClick={() => openEditMember(member)}
                              disabled={busy}
                            >
                              <Pencil size={13} />
                            </V2IconButton>
                            {member.encryptedIdCard && (
                              <button
                                type="button"
                                title={tp("identityReview")}
                                disabled={busy}
                                onClick={() => void openIdentity(member)}
                                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] px-2.5 py-1.5 text-[11px] font-black text-[#8a6a1f] hover:bg-[#f5ecd6] disabled:opacity-50"
                              >
                                <Shield size={13} />
                                {tp("identityReview")}
                              </button>
                            )}
                            {member.user?.id && (
                              <a
                                href={`/${locale}/dashboard/v2/volunteers`}
                                title={tp("volunteerLink")}
                                aria-label={tp("volunteerLink")}
                                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] px-2.5 py-1.5 text-[11px] font-black text-[#8a6a1f] hover:bg-[#f5ecd6] disabled:opacity-50"
                              >
                                <Link size={13} />
                                {tp("volunteerLink")}
                              </a>
                            )}
                            <V2IconButton
                              label={tp("approve")}
                              onClick={() => void setStatus(member, "accepted")}
                              disabled={busy || info.key === "approved"}
                            >
                              <Check size={13} />
                            </V2IconButton>
                            <V2IconButton
                              label={tp("reject")}
                              onClick={() => void setStatus(member, "rejected")}
                              danger
                              disabled={busy || info.key === "rejected"}
                            >
                              <X size={13} />
                            </V2IconButton>
                            <V2IconButton
                              label={tp("delete") || "Delete"}
                              onClick={() => void deleteMember(member)}
                              danger
                              disabled={busy}
                            >
                              <Trash2 size={13} />
                            </V2IconButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-[#f0ead9] pt-4">
            <p className="text-[11px] font-bold text-[#8a958b]">
              {tp("pageInfo", {
                current: formatLocalizedDigits(page, locale),
                total: formatLocalizedDigits(pageCount, locale),
              })}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0 || busy}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                title={tp("prevPage")}
                aria-label={tp("prevPage")}
                className="rounded-lg border border-[#e6ddc9] p-1.5 text-[#6f7a70] hover:bg-[#f5ecd6] disabled:opacity-40"
              >
                <ChevronLeft size={15} className={isRtl ? "rotate-180" : ""} />
              </button>
              <button
                type="button"
                disabled={page >= pageCount || busy}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                title={tp("nextPage")}
                aria-label={tp("nextPage")}
                className="rounded-lg border border-[#e6ddc9] p-1.5 text-[#6f7a70] hover:bg-[#f5ecd6] disabled:opacity-40"
              >
                <ChevronRight size={15} className={isRtl ? "rotate-180" : ""} />
              </button>
            </div>
          </div>
        </V2Panel>
      )}

      {inviteOpen && (
        <InvitationDialog
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
          onSent={() => {
            setInviteOpen(false);
            setNotice(tp("inviteSent") || "تم إرسال الدعوة وتسجيلها في سجل الرقابة");
          }}
        />
      )}

      {importOpen && (
        <V2Dialog title={tp("importTitle")} closeLabel={t("close")} onClose={() => setImportOpen(false)}>
          <p className="mb-4 text-xs leading-relaxed text-[#6f7a70]">{tp("importNote")}</p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setImportFile(e.target.files?.[0] ?? null);
              setImportError("");
              setImportResult(null);
            }}
            className="w-full rounded-xl border border-[#e6ddc9] bg-[#fdfcf9] p-2.5 text-xs text-[#203026] outline-none"
          />
          {importError && <p className="mt-3 text-xs font-bold text-[#b42318]">{importError}</p>}
          {importResult && (
            <p className="mt-3 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-xs font-bold text-[#1a5632]">
              {tp("importDone", {
                imported: formatLocalizedDigits(importResult.imported, locale),
                skipped: formatLocalizedDigits(importResult.skipped, locale),
              })}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-xl border border-[#e6ddc9] px-4 py-2.5 text-xs font-bold text-[#6f7a70] hover:bg-[#f5ecd6]"
            >
              {t("close")}
            </button>
            <button
              type="button"
              disabled={!importFile || importBusy}
              onClick={() => void runImport()}
              className="rounded-xl bg-[#123b24] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
            >
              {tp("importSubmit")}
            </button>
          </div>
        </V2Dialog>
      )}

      {broadcastOpen && (
        <V2Dialog title={tp("broadcastTitle")} closeLabel={t("close")} onClose={() => setBroadcastOpen(false)}>
          <p className="mb-4 text-xs leading-relaxed text-[#6f7a70]">{tp("broadcastNote")}</p>
          <V2Field label={tp("subject")}>
            <input value={broadcastSubject} onChange={(e) => setBroadcastSubject(e.target.value)} className={v2InputClass} />
          </V2Field>
          <V2Field label={tp("message")}>
            <textarea rows={6} dir="ltr" value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} className={`${v2InputClass} mt-3 font-mono text-xs`} />
          </V2Field>
          {broadcastNotice && (
            <p className="mt-3 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-xs font-bold text-[#1a5632]">
              {broadcastNotice}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBroadcastOpen(false)}
              className="rounded-xl border border-[#e6ddc9] px-4 py-2.5 text-xs font-bold text-[#6f7a70] hover:bg-[#f5ecd6]"
            >
              {t("close")}
            </button>
            <button
              type="button"
              disabled={broadcastBusy || !broadcastSubject.trim() || !broadcastMessage.trim()}
              onClick={() => void sendBroadcast()}
              className="rounded-xl bg-[#123b24] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
            >
              {broadcastBusy ? tp("sending") : tp("send")}
            </button>
          </div>
        </V2Dialog>
      )}

      {activityOpen && (
        <V2Dialog title={tp("activity")} closeLabel={t("close")} onClose={() => setActivityOpen(false)}>
          {activityLoading ? (
            <p className="py-8 text-center text-xs text-[#9aa399]">{t("loading")}</p>
          ) : activityLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#9aa399]">{tp("activityEmpty")}</p>
          ) : (
            <div className="max-h-[60vh] space-y-2 overflow-y-auto">
              {activityLogs.map((log) => {
                const visible = (value: unknown) => {
                  const text = String(value ?? "");
                  if (!text) return "";
                  const arabic = hasArabicCharacters(text);
                  return locale === "ar" ? (arabic ? text : "") : (arabic ? "" : text);
                };
                const action = visible(log.action || log.type);
                const description = visible(log.details);
                return (
                  <div key={log.id} className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3">
                    <p className="text-xs font-bold text-[#203026]">{action || "—"}</p>
                    {description && <p className="mt-1 text-[11px] text-[#6f7a70]">{description}</p>}
                    <p className="mt-1 text-[10px] tabular-nums text-[#9aa399]">
                      {log.createdAt ? formatLocalizedDigits(log.createdAt.slice(0, 10), locale) : "—"}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </V2Dialog>
      )}

      {identityMember && (
        <V2Dialog title={tp("identityTitle")} closeLabel={t("close")} onClose={() => setIdentityMember(null)}>
          <p className="mb-4 text-xs leading-relaxed text-[#6f7a70]">{tp("identityNote")}</p>
          <p className="mb-4 text-sm font-black text-[#203026]">
            {locale === "ar" ? identityMember.nameAr || identityMember.nameNl : identityMember.nameNl || identityMember.nameAr}
          </p>
          {identityBusy && !identityReview ? (
            <p className="py-6 text-center text-xs text-[#9aa399]">{tp("identityBusy")}</p>
          ) : identityError ? (
            <p className="rounded-xl border border-[#f2c9c4] bg-[#fbe9e7] px-3 py-2 text-xs font-bold text-[#b42318]">
              {isPureLocaleText(identityError, locale) ? identityError : t("error")}
            </p>
          ) : identityReview ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#8a958b]">{tp("identityOutcomeLabel")}:</span>
                <V2Pill tone={identityReview.outcome === "match" ? "good" : identityReview.outcome === "mismatch" ? "bad" : "warn"}>
                  {tp(`ai.identityOutcome.${identityReview.outcome}`)}
                </V2Pill>
                <span className="text-[11px] font-bold text-[#8a958b]">{tp("identityConfidenceLabel")}:</span>
                <V2Pill tone="neutral">{tp(`ai.identityConfidence.${identityReview.confidence}`)}</V2Pill>
              </div>
              {identityReview.reason && (
                <p className="rounded-xl border border-[#e6ddc9] bg-[#fdfcf9] p-3 text-xs leading-relaxed text-[#6f7a70]">
                  <span className="font-black text-[#1a5632]">{tp("identityReasonLabel")}: </span>
                  {identityReview.reason}
                </p>
              )}
              <p className="text-[11px] font-bold text-[#8a958b]">{tp("identityDecisionLabel")}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!identityId || Boolean(identityDecided) || identityBusy}
                  onClick={() => void decideIdentity("confirmed")}
                  className="rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-4 py-2.5 text-xs font-black text-[#1a5632] hover:bg-[#e4f0e4] disabled:opacity-50"
                >
                  {tp("identityConfirm")}
                </button>
                <button
                  type="button"
                  disabled={!identityId || Boolean(identityDecided) || identityBusy}
                  onClick={() => void decideIdentity("rejected")}
                  className="rounded-xl border border-[#f2c9c4] bg-[#fbe9e7] px-4 py-2.5 text-xs font-black text-[#b42318] hover:bg-[#f6dcd8] disabled:opacity-50"
                >
                  {tp("identityReject")}
                </button>
              </div>
              {identityDecided && (
                <p className="rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-xs font-bold text-[#1a5632]">
                  {identityDecided}
                </p>
              )}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[#9aa399]">{tp("identityDecisionPending")}</p>
          )}
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setIdentityMember(null)}
              className="rounded-xl border border-[#e6ddc9] px-4 py-2.5 text-xs font-bold text-[#6f7a70] hover:bg-[#f5ecd6]"
            >
              {t("close")}
            </button>
          </div>
        </V2Dialog>
      )}

      {editDone && (
        <p className="mt-4 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-xs font-bold text-[#1a5632]">
          {isPureLocaleText(editDone, locale) ? editDone : t("error")}
        </p>
      )}

      {editingMember && (
        <V2Dialog title={tp("edit")} closeLabel={t("close")} onClose={() => setEditingMember(null)}>
          <p className="mb-4 text-xs leading-relaxed text-[#8a958b]">{tp("editNote")}</p>
          <form onSubmit={(event) => void saveMember(event)}>
            {editError && (
              <V2FormError text={isPureLocaleText(editError, locale) ? editError : t("error")} />
            )}
            <V2Field label={locale === "ar" ? tp("fields.nameAr") : tp("fields.nameNl")}>
              <input
                dir={locale === "ar" ? "rtl" : "ltr"}
                value={locale === "ar" ? editForm.nameAr : editForm.nameNl}
                onChange={(e) =>
                  setEditForm((prev) =>
                    locale === "ar" ? { ...prev, nameAr: e.target.value } : { ...prev, nameNl: e.target.value },
                  )
                }
                className={v2InputClass}
              />
            </V2Field>
            <V2Field label={tp("fields.email")}>
              <input type="email" dir="ltr" value={editForm.email} onChange={(e) => setEditForm((prev) => ({ ...prev, email: e.target.value }))} className={v2InputClass} />
            </V2Field>
            <V2Field label={tp("fields.whatsapp")}>
              <input dir="ltr" value={editForm.whatsapp} onChange={(e) => setEditForm((prev) => ({ ...prev, whatsapp: e.target.value }))} className={v2InputClass} />
            </V2Field>
            <V2Field label={locale === "ar" ? tp("fields.originCity") : tp("fields.nlCity")}>
              <input
                dir={locale === "ar" ? "rtl" : "ltr"}
                value={locale === "ar" ? editForm.originCity : editForm.nlCity}
                onChange={(e) =>
                  setEditForm((prev) =>
                    locale === "ar" ? { ...prev, originCity: e.target.value } : { ...prev, nlCity: e.target.value },
                  )
                }
                className={v2InputClass}
              />
            </V2Field>
            <div className="mt-2 rounded-xl border border-[#e6ddc9] bg-[#fbf7ea] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-black text-[#6b5417]">{tpPlan("adminTitle")}</p>
                {isMembershipPlan(editingMember.plan) && (
                  <V2Pill tone={membershipState(editingMember) === "active" ? "good" : "bad"}>
                    {membershipState(editingMember) === "active" ? tpPlan("state.active") : tpPlan("state.expired")}
                  </V2Pill>
                )}
              </div>
              <V2Field label={tpPlan("adminPlanLabel")}>
                <select
                  dir={locale === "ar" ? "rtl" : "ltr"}
                  value={editForm.plan}
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditForm((prev) => ({
                      ...prev,
                      plan: value,
                      // Switching plan: let the server recompute the expiry from
                      // the new plan duration instead of silently keeping the old date.
                      membershipExpiresAt: value !== (editingMember.plan || "") ? "" : prev.membershipExpiresAt,
                    }));
                  }}
                  className={v2InputClass}
                >
                  <option value="">{tpPlan("adminNoPlan")}</option>
                  <option value="supporter">{tpPlan("plans.supporter")}</option>
                  <option value="vip_monthly">{tpPlan("plans.vip_monthly")}</option>
                  <option value="vip_yearly">{tpPlan("plans.vip_yearly")}</option>
                  <option value="silver">{tpPlan("plans.silver")}</option>
                  <option value="gold">{tpPlan("plans.gold")}</option>
                </select>
              </V2Field>
              <V2Field label={tpPlan("adminExpiryLabel")}>
                <input
                  type="date"
                  dir="ltr"
                  value={editForm.membershipExpiresAt}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, membershipExpiresAt: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
              <p className="text-[10px] leading-relaxed text-[#9aa399]">{tpPlan("adminExpiryHint")}</p>
            </div>
            <V2FormActions
              saveLabel={t("save")}
              cancelLabel={t("cancel")}
              busy={editBusy}
              onCancel={() => setEditingMember(null)}
            />
          </form>
        </V2Dialog>
      )}
    </V2Shell>
  );
}
