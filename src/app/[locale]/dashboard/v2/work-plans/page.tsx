"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import {
  EMPTY_PERMISSION_FLAGS,
  PERMISSION_FLAG_KEYS,
  defaultFlagsForLevel,
  type PermissionFlagKey,
  type UserPermissionFlags,
} from "@/lib/org-rbac";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import {
  V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
  v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import { Building2, Calendar, ClipboardCheck, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserPlus } from "lucide-react";

type Department = {
  id: string;
  slug: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  _count?: { users: number; workPlans: number; posts: number };
};

type OrgUnit = {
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
  counts: { people: number; activeWorkPlans: number; openTasks: number };
  activeWorkPlans: Array<{ id: string; title: string; status: string; startDate: string | null; endDate: string | null; createdAt: string }>;
};

type OrgUser = {
  id: string;
  name: string | null;
  email: string | null;
  departmentId?: string | null;
  roleLevel: number;
  subRoleTitle: string;
  status: string;
  isSystemOwner: boolean;
  department?: Department | null;
  permissions?: UserPermissionFlags | null;
};

type WorkPlan = {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: string;
  submittedAt?: string | null;
  votingClosedAt?: string | null;
  chairApprovedAt?: string | null;
  chairApprovedById?: string | null;
  chairNotes?: string | null;
  createdAt: string;
  department?: { id: string; nameAr: string; nameNl: string; nameEn: string };
  createdBy?: { id: string; name?: string | null; email?: string | null };
  tasks?: { id: string; status: string }[];
  votes?: Array<{ id: string; vote: string; comment?: string | null; createdAt: string; user: { id: string; name?: string | null; email?: string | null } }>;
};

type PlanDialogForm = {
  departmentId: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  status: string;
};

const emptyPlanDialog: PlanDialogForm = {
  departmentId: "",
  title: "",
  description: "",
  startDate: "",
  endDate: "",
  status: "active",
};

function deptTitle(d: { nameAr: string; nameNl: string | null; nameEn: string | null }, locale: string) {
  if (locale === "nl") return d.nameNl ?? d.nameAr;
  if (locale === "en") return d.nameEn ?? d.nameAr;
  return d.nameAr;
}

function unitToDeptId(orgUnits: OrgUnit[], unitId: string): string {
  const unit = orgUnits.find((u) => u.id === unitId);
  return unit?.departmentId ?? unitId;
}

function statusTone(status: string) {
  if (status === "APPROVED" || status === "active" || status === "completed") return "good" as const;
  if (status === "DRAFT" || status === "draft" || status === "pending" || status === "PENDING_CHAIR_APPROVAL") return "warn" as const;
  if (status === "BOARD_VOTING") return "warn" as const;
  return "bad" as const;
}

export default function V2WorkPlansPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.workPlans");
  const tOrg = useTranslations("dashboardV2.org");
  const locale = useLocale();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [orgUnits, setOrgUnits] = useState<OrgUnit[]>([]);
  const [plans, setPlans] = useState<WorkPlan[]>([]);
  const [users, setUsers] = useState<OrgUser[]>([]);
  const [selectedDept, setSelectedDept] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Panel 1: Assign department & 6 permission flags to a user
  const [targetUserId, setTargetUserId] = useState("");
  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignLevel, setAssignLevel] = useState<number>(2);
  const [assignSubTitle, setAssignSubTitle] = useState("");
  const [assignFlags, setAssignFlags] = useState<UserPermissionFlags>({ ...defaultFlagsForLevel(2) });
  const [userAssignments, setUserAssignments] = useState<Array<{ id: string; unitId: string; position: string; title: string | null; unit: { code: string; nameAr: string; nameNl: string | null; nameEn: string | null } }>>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);

  // Panel 2: Quick create work plan + optional direct volunteer task
  const [quickPlanTitle, setQuickPlanTitle] = useState("");
  const [quickPlanDesc, setQuickPlanDesc] = useState("");
  const [quickPlanDeptId, setQuickPlanDeptId] = useState("");
  const [quickTaskAssignee, setQuickTaskAssignee] = useState("");
  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const [quickTaskDue, setQuickTaskDue] = useState("");

  // Edit Work Plan Dialog
  const [editing, setEditing] = useState<WorkPlan | "new" | null>(null);
  const [form, setForm] = useState<PlanDialogForm>(emptyPlanDialog);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [unitRes, planRes, userRes] = await Promise.all([
        v2Api<{ units?: OrgUnit[] }>("/api/organization/units"),
        v2Api<{ plans?: WorkPlan[] }>(selectedDept ? `/api/work-plans?departmentId=${encodeURIComponent(selectedDept)}` : "/api/work-plans"),
        v2Api<{ users?: OrgUser[] }>("/api/users?limit=200").catch(() => ({ users: [] })),
      ]);
      const units = (unitRes.units ?? []).filter((u) => u.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
      setOrgUnits(units);
      setDepartments(units.map((u) => ({
        id: u.id,
        slug: u.code,
        nameAr: u.nameAr,
        nameNl: u.nameNl ?? "",
        nameEn: u.nameEn ?? "",
        _count: { users: u.counts.people, workPlans: u.counts.activeWorkPlans, posts: u.counts.openTasks },
      })));
      setPlans(planRes.plans ?? []);
      setUsers(userRes.users ?? []);
      if (units.length > 0 && !units.some((u) => u.id === assignDeptId)) {
        setAssignDeptId(units[0].id);
        setQuickPlanDeptId(units[0].id);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [selectedDept, assignDeptId]);

  useEffect(() => {
    void load();
  }, [load]);

  function onSelectMember(userId: string) {
    setTargetUserId(userId);
    const found = users.find((u) => u.id === userId);
    if (!found) return;
    if (found.departmentId) setAssignDeptId(found.departmentId);
    setAssignLevel(found.roleLevel ?? 3);
    setAssignSubTitle(found.subRoleTitle || "");
    setAssignFlags({ ...EMPTY_PERMISSION_FLAGS, ...(found.permissions || defaultFlagsForLevel(found.roleLevel ?? 3)) });
    void loadUserAssignments(userId);
  }

  async function loadUserAssignments(userId: string) {
    setAssignmentsLoading(true);
    try {
      const data = await v2Api<Array<{ id: string; unitId: string; position: string; title: string | null; unit: { code: string; nameAr: string; nameNl: string | null; nameEn: string | null } }>>(`/api/users/${userId}/assignments`);
      setUserAssignments(data ?? []);
    } catch {
      setUserAssignments([]);
    } finally {
      setAssignmentsLoading(false);
    }
  }

  async function addUserAssignment() {
    if (!targetUserId || !assignDeptId || !assignSubTitle.trim()) return;
    setBusy(true);
    setNotice("");
    setError(false);
    try {
      await v2Api(`/api/users/${targetUserId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: assignDeptId,
          position: assignSubTitle.trim(),
          title: assignSubTitle.trim(),
          permissions: assignFlags,
          status: "active",
        }),
      });
      setNotice(tp("savedNotice"));
      await loadUserAssignments(targetUserId);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function removeUserAssignment(assignmentId: string) {
    if (!targetUserId) return;
    setBusy(true);
    try {
      await v2Api(`/api/users/${targetUserId}/assignments`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId }),
      });
      setUserAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitRoleAssignment(event: React.FormEvent) {
    event.preventDefault();
    if (!targetUserId || !assignDeptId || !assignSubTitle.trim()) return;
    setBusy(true);
    setNotice("");
    setError(false);
    try {
      await v2Api("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetUserId,
          departmentId: unitToDeptId(orgUnits, assignDeptId),
          roleLevel: assignLevel,
          subRoleTitle: assignSubTitle.trim(),
          status: "active",
        }),
      });
      await v2Api(`/api/users/${targetUserId}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flags: assignFlags }),
      });
      setNotice(tp("savedNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitQuickPlan(event: React.FormEvent) {
    event.preventDefault();
    if (!quickPlanTitle.trim() || !quickPlanDeptId) return;
    setBusy(true);
    setNotice("");
    setError(false);
    try {
      await v2Api("/api/work-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: unitToDeptId(orgUnits, quickPlanDeptId),
          title: quickPlanTitle.trim(),
          description: quickPlanDesc.trim() || null,
          status: "active",
          taskTitle: quickTaskTitle.trim() || undefined,
          assignedTo: quickTaskAssignee || undefined,
          dueDate: quickTaskDue || undefined,
        }),
      });
      setQuickPlanTitle("");
      setQuickPlanDesc("");
      setQuickTaskTitle("");
      setQuickTaskDue("");
      setQuickTaskAssignee("");
      setNotice(tp("savedNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function openNew() {
    setForm({ ...emptyPlanDialog, departmentId: unitToDeptId(orgUnits, selectedDept || departments[0]?.id || "") });
    setFormError("");
    setEditing("new");
  }

  function openEdit(plan: WorkPlan) {
    setForm({
      departmentId: plan.departmentId,
      title: plan.title,
      description: plan.description ?? "",
      startDate: plan.startDate ? plan.startDate.slice(0, 10) : "",
      endDate: plan.endDate ? plan.endDate.slice(0, 10) : "",
      status: plan.status || "active",
    });
    setFormError("");
    setEditing(plan);
  }

  async function saveDialog(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !form.departmentId || !editing) return;
    setBusy(true);
    setFormError("");
    try {
      const payload = {
        departmentId: form.departmentId,
        title: form.title.trim(),
        description: form.description.trim() || null,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        status: form.status,
      };
      if (editing === "new") {
        await v2Api("/api/work-plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await v2Api("/api/work-plans", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editing.id, ...payload }),
        });
      }
      setEditing(null);
      await load();
    } catch {
      setFormError(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function removePlan(plan: WorkPlan) {
    if (!window.confirm(t("confirmDelete"))) return;
    setBusy(true);
    try {
      await v2Api("/api/work-plans", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: plan.id }),
      });
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitPlan(plan: WorkPlan) {
    setBusy(true);
    try {
      await v2Api(`/api/work-plans/${plan.id}/submit`, { method: "POST" });
      setNotice(tp("submittedNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function castVote(planId: string, vote: "APPROVE" | "REJECT" | "ABSTAIN") {
    setBusy(true);
    try {
      await v2Api(`/api/work-plans/${planId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote }),
      });
      setNotice(tp("voteCastNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function closeVoting(plan: WorkPlan) {
    if (!window.confirm(tp("confirmCloseVoting"))) return;
    setBusy(true);
    try {
      await v2Api(`/api/work-plans/${plan.id}/close-voting`, { method: "POST" });
      setNotice(tp("votingClosedNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function chairDecision(planId: string, action: "approve" | "request_changes" | "reject") {
    setBusy(true);
    try {
      await v2Api(`/api/work-plans/${planId}/chair-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      setNotice(tp("chairDecisionNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const selectedUnit = orgUnits.find((u) => u.id === selectedDept);
  const selectedDeptId = selectedUnit?.departmentId ?? selectedDept;
  const departmentMembers = users.filter((u) => !selectedDept || u.departmentId === selectedDeptId);

  return (
    <V2Shell active="/dashboard/v2/work-plans" section={t("breadcrumbWorkPlans")}>
      <V2Intro title={tp("title")} note={tp("note")}>
        <div className="flex flex-wrap items-center gap-2">
          <V2PrimaryButton label={tp("createPlan")} onClick={openNew}>
            <Plus size={15} />
          </V2PrimaryButton>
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

      {notice && <V2Message text={notice} />}
      {error && <V2Message text={t("error")} error />}

      {loading ? (
        <V2Message text={t("loading")} />
      ) : (
        <div className="space-y-6">
          {/* بطاقات الوحدات التنظيمية */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {orgUnits.map((unit) => {
              const active = selectedDept === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => setSelectedDept(active ? "" : unit.id)}
                  className={`rounded-2xl border p-4 text-start transition-all ${active
                    ? "border-[#1a5632] bg-[#1a5632] text-white shadow-md"
                    : "border-[#e6ddc9] bg-white text-[#203026] shadow-sm hover:border-[#c8a84e]"
                    }`}
                >
                  <div className="flex items-center gap-2">
                    <Building2 size={16} className={active ? "text-[#e2c77c]" : "text-[#8a6a1f]"} />
                    <h2 className="text-sm font-black">{deptTitle(unit, locale)}</h2>
                  </div>
                  <div className={`mt-3 flex gap-4 text-[11px] font-bold ${active ? "text-white/80" : "text-[#6f7a70]"}`}>
                    <span>{tp("membersCount")}: {formatLocalizedDigits(unit.counts.people, locale)}</span>
                    <span>{tp("plansCount")}: {formatLocalizedDigits(unit.counts.activeWorkPlans, locale)}</span>
                    <span>{tp("postsCount")}: {formatLocalizedDigits(unit.counts.openTasks, locale)}</span>
                  </div>
                  {unit.subTabs.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-[#f0ead9]">
                      <p className="mb-1 text-[10px] font-black text-[#8a6a1f]">{tOrg("subCommittees")}</p>
                      <div className="flex flex-wrap gap-1">
                        {unit.subTabs.map((tab) => (
                          <span key={tab} className="rounded-md border border-[#f0ead9] bg-[#fdfcf9] px-2 py-0.5 text-[10px] font-bold text-[#6f7a70]">
                            {tab}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* لوحة التحكم السريعة ذات العمودين: 1. إسناد الصلاحيات | 2. إضافة خطة عمل ومهمة */}
          <div className="grid gap-6 lg:grid-cols-2">
            <V2Panel>
              <h3 className="mb-4 flex items-center gap-2 text-sm font-black text-[#123b24]">
                <UserPlus size={16} className="text-[#8a6a1f]" />
                {tp("assignSectionTitle")}
              </h3>
              <form onSubmit={(e) => void submitRoleAssignment(e)} className="space-y-3">
                <V2Field label={tp("selectMember")}>
                  <select required value={targetUserId} onChange={(e) => onSelectMember(e.target.value)} className={v2InputClass}>
                    <option value="">{tp("selectMemberPlaceholder")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {(u.name || u.email || u.id)} — {u.subRoleTitle}
                      </option>
                    ))}
                  </select>
                </V2Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <V2Field label={tOrg("fields.department")}>
                    <select required value={assignDeptId} onChange={(e) => setAssignDeptId(e.target.value)} className={v2InputClass}>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
                      ))}
                    </select>
                  </V2Field>
                  <V2Field label={tOrg("fields.roleLevel")}>
                    <select value={String(assignLevel)} onChange={(e) => setAssignLevel(Number(e.target.value))} className={v2InputClass}>
                      {(["1", "2", "3"] as const).map((lvl) => (
                        <option key={lvl} value={lvl}>{tOrg(`levels.${lvl}`)}</option>
                      ))}
                    </select>
                  </V2Field>
                </div>
                <V2Field label={tOrg("fields.subRoleTitle")}>
                  <input required value={assignSubTitle} onChange={(e) => setAssignSubTitle(e.target.value)} className={v2InputClass} />
                </V2Field>
                <div>
                  <p className="mb-2 text-xs font-black text-[#4d5a50]">{tp("grantedPermissions")}</p>
                  <div className="grid gap-2 rounded-xl border border-[#e6ddc9] bg-[#fdfcf9] p-3 sm:grid-cols-2">
                    {PERMISSION_FLAG_KEYS.map((key: PermissionFlagKey) => (
                      <label key={key} className="flex items-center gap-2 text-xs font-bold text-[#203026]">
                        <input
                          type="checkbox"
                          checked={Boolean(assignFlags[key])}
                          onChange={(e) => setAssignFlags((prev) => ({ ...prev, [key]: e.target.checked }))}
                          className="h-4 w-4 accent-[#1a5632]"
                        />
                        {tOrg(`flags.${key}`)}
                      </label>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || !targetUserId}
                  className="rounded-xl bg-[#123b24] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
                >
                  {tp("saveActivateRole")}
                </button>
                {targetUserId && (
                  <div className="mt-4 space-y-2">
                    <h4 className="text-xs font-black text-[#1a5632]">{tp("activePositions")}</h4>
                    {assignmentsLoading ? (
                      <p className="text-[11px] text-[#9aa399]">{tp("loadingPositions")}</p>
                    ) : userAssignments.length === 0 ? (
                      <p className="text-[11px] text-[#9aa399]">{tp("noPositionsYet")}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {userAssignments.map((a) => (
                          <span
                            key={a.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ddc9] bg-white px-2.5 py-1 text-[10px] font-bold text-[#203026]"
                          >
                            <span className="truncate">{a.position}</span>
                            <button
                              type="button"
                              onClick={() => void removeUserAssignment(a.id)}
                              disabled={busy}
                              className="rounded-full p-1 text-[#6f7a70] hover:bg-[#f5ecd6] hover:text-[#b42318] disabled:opacity-40"
                              aria-label={tp("removePosition")}
                            >
                              <span className="text-[9px]">×</span>
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void addUserAssignment()}
                      disabled={busy || !targetUserId || !assignDeptId || !assignSubTitle.trim()}
                      className="mt-2 w-full rounded-xl border border-[#e6ddc9] bg-[#fbf7ea] px-3 py-2 text-[11px] font-bold text-[#8a6a1f] hover:bg-[#f5ecd6] disabled:opacity-50"
                    >
                      {tp("addAnotherPosition")}
                    </button>
                  </div>
                )}
              </form>
            </V2Panel>

            <V2Panel>
              <h3 className="mb-4 flex items-center gap-2 text-sm font-black text-[#123b24]">
                <ClipboardCheck size={16} className="text-[#8a6a1f]" />
                {tp("planSectionTitle")}
              </h3>
              <form onSubmit={(e) => void submitQuickPlan(e)} className="space-y-3">
                <V2Field label={tOrg("fields.department")}>
                  <select required value={quickPlanDeptId} onChange={(e) => setQuickPlanDeptId(e.target.value)} className={v2InputClass}>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
                    ))}
                  </select>
                </V2Field>
                <V2Field label={t("pages.tasks.fields.title")}>
                  <input
                    required
                    value={quickPlanTitle}
                    onChange={(e) => setQuickPlanTitle(e.target.value)}
                    placeholder={tp("planTitlePlaceholder")}
                    className={v2InputClass}
                  />
                </V2Field>
                <V2Field label={t("pages.tasks.fields.description")}>
                  <textarea
                    rows={2}
                    value={quickPlanDesc}
                    onChange={(e) => setQuickPlanDesc(e.target.value)}
                    placeholder={tp("planDescPlaceholder")}
                    className={v2InputClass}
                  />
                </V2Field>
                <V2Field label={tp("assignVolunteer")}>
                  <select value={quickTaskAssignee} onChange={(e) => setQuickTaskAssignee(e.target.value)} className={v2InputClass}>
                    <option value="">{tp("selectVolunteerPlaceholder")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name || u.email}</option>
                    ))}
                  </select>
                </V2Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <V2Field label={tp("taskTitleDue")}>
                    <input
                      value={quickTaskTitle}
                      onChange={(e) => setQuickTaskTitle(e.target.value)}
                      placeholder={tp("taskTitlePlaceholder")}
                      className={v2InputClass}
                    />
                  </V2Field>
                  <V2Field label={tOrg("fields.dueDate")}>
                    <input type="date" value={quickTaskDue} onChange={(e) => setQuickTaskDue(e.target.value)} className={v2InputClass} />
                  </V2Field>
                </div>
                <button
                  type="submit"
                  disabled={busy || !quickPlanTitle.trim()}
                  className="rounded-xl bg-[#123b24] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
                >
                  {tp("approvePlanSendTask")}
                </button>
              </form>
            </V2Panel>
          </div>

          {/* قائمة خطط العمل */}
          <V2Panel>
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-black text-[#1a5632]">
                {selectedDept
                  ? deptTitle(departments.find((d) => d.id === selectedDept) || { nameAr: "", nameNl: "", nameEn: "" }, locale)
                  : tOrg("fields.allDepartments")}
              </span>
              {selectedDept && (
                <button type="button" onClick={() => setSelectedDept("")} className="text-xs font-bold text-[#8a6a1f] hover:underline">
                  {tOrg("fields.allDepartments")}
                </button>
              )}
            </div>

            {plans.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#9aa399]">{tp("empty")}</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {plans.map((plan) => (
                  <article key={plan.id} className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black text-[#203026]">{plan.title}</h3>
                        {plan.department && (
                          <p className="mt-1 text-[11px] font-bold text-[#8a6a1f]">{deptTitle(plan.department, locale)}</p>
                        )}
                      </div>
                      <V2Pill tone={statusTone(plan.status)}>{tOrg(`planStatuses.${plan.status}`)}</V2Pill>
                    </div>
                    {plan.description && <p className="mt-2 text-xs leading-relaxed text-[#6f7a70]">{plan.description}</p>}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0ead9] pt-3 text-[11px] text-[#8a958b]">
                      <span className="flex items-center gap-1.5 tabular-nums">
                        <Calendar size={13} className="text-[#8a6a1f]" />
                        {plan.startDate ? formatLocalizedDigits(plan.startDate.slice(0, 10), locale) : "—"}
                        {" → "}
                        {plan.endDate ? formatLocalizedDigits(plan.endDate.slice(0, 10), locale) : "—"}
                      </span>
                      <span>
                        {tp("tasksCount")}: {formatLocalizedDigits(plan.tasks?.length ?? 0, locale)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <V2IconButton label={t("edit")} onClick={() => openEdit(plan)} disabled={busy}>
                          <Pencil size={13} />
                        </V2IconButton>
                        <V2IconButton label={t("delete")} onClick={() => void removePlan(plan)} danger disabled={busy}>
                          <Trash2 size={13} />
                        </V2IconButton>
                      </div>

                      {/* أزرار دورة الحوكمة حسب الحالة */}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {plan.status === "DRAFT" && (
                          <button
                            type="button"
                            onClick={() => void submitPlan(plan)}
                            disabled={busy}
                            className="rounded-xl border border-[#1a5632] bg-[#1a5632] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#226b3f] disabled:opacity-50"
                          >
                            {tp("btnSubmit")}
                          </button>
                        )}
                        {plan.status === "BOARD_VOTING" && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void castVote(plan.id, "APPROVE")}
                              disabled={busy}
                              className="rounded-xl border border-[#123b24] bg-[#123b24] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
                            >
                              {tp("btnVoteApprove")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void castVote(plan.id, "REJECT")}
                              disabled={busy}
                              className="rounded-xl border border-[#b3261e] bg-[#b3261e] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#d93025] disabled:opacity-50"
                            >
                              {tp("btnVoteReject")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void castVote(plan.id, "ABSTAIN")}
                              disabled={busy}
                              className="rounded-xl border border-[#8a6a1f] bg-[#8a6a1f] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#a8823c] disabled:opacity-50"
                            >
                              {tp("btnVoteAbstain")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void closeVoting(plan)}
                              disabled={busy}
                              className="rounded-xl border border-[#6f7a70] bg-[#6f7a70] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#8a958b] disabled:opacity-50"
                            >
                              {tp("btnCloseVoting")}
                            </button>
                          </div>
                        )}
                        {plan.status === "PENDING_CHAIR_APPROVAL" && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void chairDecision(plan.id, "approve")}
                              disabled={busy}
                              className="rounded-xl border border-[#123b24] bg-[#123b24] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#1a5632] disabled:opacity-50"
                            >
                              {tp("btnChairApprove")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void chairDecision(plan.id, "request_changes")}
                              disabled={busy}
                              className="rounded-xl border border-[#8a6a1f] bg-[#8a6a1f] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#a8823c] disabled:opacity-50"
                            >
                              {tp("btnChairChanges")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void chairDecision(plan.id, "reject")}
                              disabled={busy}
                              className="rounded-xl border border-[#b3261e] bg-[#b3261e] px-3 py-1.5 text-[10px] font-black text-white shadow-sm hover:bg-[#d93025] disabled:opacity-50"
                            >
                              {tp("btnChairReject")}
                            </button>
                          </div>
                        )}
                        {plan.status === "APPROVED" && (
                          <span className="rounded-xl border border-[#123b24] bg-[#123b24]/10 px-3 py-1.5 text-[10px] font-black text-[#123b26]">
                            {tOrg("planStatuses.APPROVED")}
                          </span>
                        )}
                        {plan.status === "CHANGES_REQUESTED" && (
                          <span className="rounded-xl border border-[#8a6a1f] bg-[#8a6a1f]/10 px-3 py-1.5 text-[10px] font-black text-[#8a6a1f]">
                            {tOrg("planStatuses.CHANGES_REQUESTED")}
                          </span>
                        )}
                        {plan.status === "REJECTED" && (
                          <span className="rounded-xl border border-[#b3261e] bg-[#b3261e]/10 px-3 py-1.5 text-[10px] font-black text-[#b3261e]">
                            {tOrg("planStatuses.REJECTED")}
                          </span>
                        )}
                      </div>

                      {plan.votes && plan.votes.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[#f0ead9]">
                          <p className="mb-1 text-[10px] font-black text-[#8a6a1f]">{tp("voteSummary")}</p>
                          <div className="flex flex-wrap gap-2">
                            <span className="rounded-md bg-[#123b24]/10 px-2 py-0.5 text-[10px] font-bold text-[#123b24]">
                              {tp("voteApprove")}: {plan.votes.filter((v) => v.vote === "APPROVE").length}
                            </span>
                            <span className="rounded-md bg-[#b3261e]/10 px-2 py-0.5 text-[10px] font-bold text-[#b3261e]">
                              {tp("voteReject")}: {plan.votes.filter((v) => v.vote === "REJECT").length}
                            </span>
                            <span className="rounded-md bg-[#8a6a1f]/10 px-2 py-0.5 text-[10px] font-bold text-[#8a6a1f]">
                              {tp("voteAbstain")}: {plan.votes.filter((v) => v.vote === "ABSTAIN").length}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </V2Panel>

          {/* جدول الهيكل التنظيمي الفعّال حالياً */}
          <V2Panel>
            <h3 className="mb-4 text-sm font-black text-[#123b24]">{tp("activeOrgTitle")}</h3>
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                    <th className="py-2.5 text-start">{t("pages.users.table.name")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.department")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.subRoleTitle")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.status")}</th>
                    <th className="py-2.5 text-start">{tp("activePermissionsCol")}</th>
                  </tr>
                </thead>
                <tbody>
                  {departmentMembers.map((u) => {
                    const activeFlags = PERMISSION_FLAG_KEYS.filter(
                      (k) => u.isSystemOwner || u.roleLevel <= 1 || Boolean(u.permissions?.[k])
                    );
                    return (
                      <tr key={u.id} className="border-b border-[#f0ead9]">
                        <td className="py-3 font-bold text-[#203026]">
                          <span className="inline-flex items-center gap-1">
                            {u.isSystemOwner && <ShieldCheck size={13} className="text-[#8a6a1f]" />}
                            {u.name || u.email || "—"}
                          </span>
                        </td>
                        <td className="py-3 text-[#4d5a50]">
                          {u.department ? deptTitle(u.department, locale) : tOrg("fields.unassignedDept")}
                        </td>
                        <td className="py-3 text-[#6f7a70]">
                          {u.subRoleTitle} ({tOrg(`levels.${u.roleLevel ?? 3}`)})
                        </td>
                        <td className="py-3">
                          <V2Pill tone={statusTone(u.status)}>{tOrg(`statuses.${u.status || "active"}`)}</V2Pill>
                        </td>
                        <td className="py-3">
                          {activeFlags.length === 0 ? (
                            <span className="text-[#9aa399]">{tp("noActivePerms")}</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {activeFlags.map((flagKey) => (
                                <span
                                  key={flagKey}
                                  className="rounded-md bg-[#f5ecd6] px-2 py-0.5 text-[10px] font-bold text-[#8a6a1f]"
                                >
                                  {tOrg(`flags.${flagKey}`)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </V2Panel>
        </div>
      )}

      {editing && (
        <V2Dialog
          title={editing === "new" ? tp("createPlan") : tp("editPlan")}
          closeLabel={t("close")}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={(e) => void saveDialog(e)}>
            {formError && <V2FormError text={formError} />}
            <V2Field label={tOrg("fields.department")}>
              <select
                required
                disabled={editing !== "new"}
                value={form.departmentId}
                onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                className={v2InputClass}
              >
                <option value="">{tOrg("fields.unassignedDept")}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
                ))}
              </select>
            </V2Field>
            <V2Field label={t("pages.tasks.fields.title")}>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className={v2InputClass}
              />
            </V2Field>
            <V2Field label={t("pages.tasks.fields.description")}>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className={v2InputClass}
              />
            </V2Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <V2Field label={tOrg("fields.startDate")}>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
              <V2Field label={tOrg("fields.endDate")}>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
              <V2Field label={tOrg("fields.status")}>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className={v2InputClass}
                >
                  {(["DRAFT", "BOARD_VOTING", "PENDING_CHAIR_APPROVAL", "APPROVED", "CHANGES_REQUESTED", "REJECTED", "draft", "active", "completed"] as const).map((st) => (
                    <option key={st} value={st}>{tOrg(`planStatuses.${st}`)}</option>
                  ))}
                </select>
              </V2Field>
            </div>
            <V2FormActions
              saveLabel={t("save")}
              cancelLabel={t("cancel")}
              busy={busy}
              onCancel={() => setEditing(null)}
            />
          </form>
        </V2Dialog>
      )}
    </V2Shell>
  );
}
