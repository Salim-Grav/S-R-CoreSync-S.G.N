"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import {
  V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
  v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import {
  Briefcase, Building2, CalendarHeart, ClipboardList, Cpu, Crown, ExternalLink, FileText, Globe2, Handshake, Lock, Megaphone,
  Network, Plus, RefreshCw, Scale, ShieldCheck, Trash2, UserPlus, Users, Wallet,
} from "lucide-react";

type UnitKind = "governing" | "executive";
type TargetType = "user" | "member" | "volunteer";

type Unit = {
  id: string;
  code: string;
  kind: UnitKind;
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
  activeWorkPlans: { id: string; title: string; status: string; startDate: string | null; endDate: string | null; createdAt: string }[];
};

type Summary = {
  totalUnits: number;
  governingUnits: number;
  executiveUnits: number;
  activeAssignments: number;
  activeWorkPlans: number;
};

type PositionDef = { key: string; labelAr: string };

type Assignment = {
  id: string;
  unitId: string;
  targetType: TargetType;
  targetId: string;
  position: string;
  title: string | null;
  status: string;
  notes: string | null;
  permissions: Record<PermKey, boolean>;
  createdAt: string;
  unit: { id: string; code: string; kind: string; nameAr: string; icon: string | null } | null;
  target: {
    name: string;
    email: string | null;
    phone: string | null;
    status: string | null;
    linkedUserId: string | null;
    subtitle: string | null;
  };
};

type Candidate = {
  targetType: TargetType;
  targetId: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string | null;
  subtitle: string | null;
  linkedUserId: string | null;
};

const PERMISSION_KEYS = [
  "canManageUnitMembers",
  "canCreateWorkPlans",
  "canAssignTasks",
  "canViewReports",
  "canReadFinance",
  "canAudit",
] as const;
type PermKey = (typeof PERMISSION_KEYS)[number];
const WRITE_PERMISSION_KEYS: PermKey[] = ["canManageUnitMembers", "canCreateWorkPlans", "canAssignTasks"];

const POSITION_KEYS = ["head", "coordinator", "office_member", "volunteer", "committee_member"] as const;

const ICON_MAP: Record<string, typeof Users> = {
  Crown, ShieldCheck, Scale, FileText, Cpu, Wallet, Megaphone, Handshake, Globe2, CalendarHeart, Briefcase,
};

function emptyPermissions(): Record<PermKey, boolean> {
  return {
    canManageUnitMembers: false,
    canCreateWorkPlans: false,
    canAssignTasks: false,
    canViewReports: false,
    canReadFinance: false,
    canAudit: false,
  };
}

/** افتراضيات المنصب (مطابقة لدالة الخادم defaultPermissionsForPosition في src/lib/org-structure.ts) */
function defaultPermissions(unitCode: string, positionKey: string, auditUnitCode: string): Record<PermKey, boolean> {
  const flags = emptyPermissions();
  if (positionKey === "head") {
    flags.canManageUnitMembers = true;
    flags.canCreateWorkPlans = true;
    flags.canAssignTasks = true;
    flags.canViewReports = true;
  } else if (positionKey === "coordinator") {
    flags.canCreateWorkPlans = true;
    flags.canAssignTasks = true;
    flags.canViewReports = true;
  } else if (positionKey === "office_member" || positionKey === "committee_member") {
    flags.canViewReports = true;
  }
  if (unitCode === "finance" && (positionKey === "head" || positionKey === "coordinator" || positionKey === "office_member")) {
    flags.canReadFinance = true;
  }
  if (unitCode === auditUnitCode) {
    flags.canManageUnitMembers = false;
    flags.canCreateWorkPlans = false;
    flags.canAssignTasks = false;
    flags.canViewReports = true;
    flags.canReadFinance = true;
    flags.canAudit = true;
  }
  return flags;
}

function unitTitle(unit: { nameAr: string; nameNl?: string | null; nameEn?: string | null }, locale: string) {
  if (locale === "nl") return unit.nameNl || unit.nameAr;
  if (locale === "en") return unit.nameEn || unit.nameAr;
  return unit.nameAr;
}

type AssignForm = {
  unitId: string;
  targetType: TargetType;
  targetId: string;
  positionKey: string;
  title: string;
  notes: string;
  permissions: Record<PermKey, boolean>;
  permsTouched: boolean;
  planTitle: string;
  planDesc: string;
  taskTitle: string;
  taskDue: string;
  taskPriority: string;
};

const EMPTY_FORM: AssignForm = {
  unitId: "",
  targetType: "user",
  targetId: "",
  positionKey: "office_member",
  title: "",
  notes: "",
  permissions: emptyPermissions(),
  permsTouched: false,
  planTitle: "",
  planDesc: "",
  taskTitle: "",
  taskDue: "",
  taskPriority: "medium",
};

const inputClass = v2InputClass;

export default function V2OrganizationPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.organization");
  const locale = useLocale();

  const [units, setUnits] = useState<Unit[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [positions, setPositions] = useState<PositionDef[]>([]);
  const [auditUnitCode, setAuditUnitCode] = useState("internal_audit");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  // نافذة التعيين
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AssignForm>({ ...EMPTY_FORM });
  const [formError, setFormError] = useState("");

  // المرشحون (مستخدمون / أعضاء ومتقدمون / متطوعون)
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidateType, setCandidateType] = useState<"all" | TargetType>("all");
  const [candidateQuery, setCandidateQuery] = useState("");
  const [candidatesLoading, setCandidatesLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [unitsRes, assignRes] = await Promise.all([
        v2Api<{ units?: Unit[]; summary?: Summary; positions?: PositionDef[]; auditUnitCode?: string }>("/api/organization/units"),
        v2Api<{ assignments?: Assignment[] }>("/api/organization/assignments").catch(() => ({ assignments: [] })),
      ]);
      setUnits(unitsRes.units ?? []);
      setSummary(unitsRes.summary ?? null);
      setPositions(unitsRes.positions ?? []);
      if (unitsRes.auditUnitCode) setAuditUnitCode(unitsRes.auditUnitCode);
      setAssignments(assignRes.assignments ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadCandidates = useCallback(async (query: string, type: "all" | TargetType) => {
    setCandidatesLoading(true);
    try {
      const params = new URLSearchParams();
      if (type !== "all") params.set("type", type);
      if (query.trim()) params.set("q", query.trim());
      const res = await v2Api<{ candidates?: Candidate[] }>(`/api/organization/candidates?${params.toString()}`);
      setCandidates(res.candidates ?? []);
    } catch {
      setCandidates([]);
    } finally {
      setCandidatesLoading(false);
    }
  }, []);

  const governing = useMemo(() => units.filter((u) => u.kind === "governing"), [units]);
  const executive = useMemo(() => units.filter((u) => u.kind === "executive"), [units]);

  const selectedUnit = useMemo(() => units.find((u) => u.id === form.unitId) || null, [units, form.unitId]);
  const isAuditSelected = Boolean(selectedUnit && selectedUnit.code === auditUnitCode);

  function positionLabel(positionKey: string) {
    return tp(`positions.${positionKey}`);
  }

  function localizedPositionFromArabic(arabicLabel: string) {
    const found = positions.find((p) => p.labelAr === arabicLabel);
    if (found) return positionLabel(found.key);
    const byKey = POSITION_KEYS.find((k) => k === arabicLabel);
    return byKey ? positionLabel(byKey) : arabicLabel;
  }

  function openAssign(unitId?: string) {
    const targetUnit =
      units.find((u) => u.id === unitId) ||
      units.find((u) => u.kind === "executive") ||
      units[0];
    const unitCode = targetUnit?.code || "";
    const positionKey = "office_member";
    setForm({
      ...EMPTY_FORM,
      unitId: targetUnit?.id || "",
      positionKey,
      permissions: defaultPermissions(unitCode, positionKey, auditUnitCode),
    });
    setFormError("");
    setCandidates([]);
    setCandidateQuery("");
    setCandidateType("all");
    setModalOpen(true);
    void loadCandidates("", "all");
  }

  function updateUnit(unitId: string) {
    const unit = units.find((u) => u.id === unitId);
    setForm((prev) => ({
      ...prev,
      unitId,
      permissions: prev.permsTouched && unit?.code !== auditUnitCode
        ? prev.permissions
        : defaultPermissions(unit?.code || "", prev.positionKey, auditUnitCode),
    }));
  }

  function updatePosition(positionKey: string) {
    setForm((prev) => ({
      ...prev,
      positionKey,
      permissions: prev.permsTouched && !isAuditSelected
        ? prev.permissions
        : defaultPermissions(selectedUnit?.code || "", positionKey, auditUnitCode),
    }));
  }

  function togglePermission(key: PermKey) {
    if (isAuditSelected && WRITE_PERMISSION_KEYS.includes(key)) return;
    setForm((prev) => ({
      ...prev,
      permsTouched: true,
      permissions: { ...prev.permissions, [key]: !prev.permissions[key] },
    }));
  }

  function selectCandidate(value: string) {
    if (!value) {
      setForm((prev) => ({ ...prev, targetId: "" }));
      return;
    }
    const idx = value.indexOf(":");
    const targetType = value.slice(0, idx) as TargetType;
    const targetId = value.slice(idx + 1);
    setForm((prev) => ({ ...prev, targetType, targetId }));
  }

  async function submitAssignment(event: React.FormEvent) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    // التحقق من صحة البيانات قبل الإرسال
    if (!form.unitId) {
      setFormError(tp("validation.unitRequired"));
      return;
    }
    if (!form.targetId) {
      setFormError(tp("validation.personRequired"));
      return;
    }
    if (!form.positionKey) {
      setFormError(tp("validation.positionRequired"));
      return;
    }
    const positionDef = positions.find((p) => p.key === form.positionKey);
    if (!positionDef) {
      setFormError(tp("validation.invalidPosition"));
      return;
    }
    if (form.taskTitle.trim() && !form.taskDue) {
      setFormError(tp("validation.taskDueRequired"));
      return;
    }

    setSaving(true);
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        unitId: form.unitId,
        targetType: form.targetType,
        targetId: form.targetId,
        position: positionDef.labelAr,
        title: form.title.trim() || undefined,
        notes: form.notes.trim() || undefined,
        permissions: isAuditSelected
          ? { ...form.permissions, canManageUnitMembers: false, canCreateWorkPlans: false, canAssignTasks: false, canViewReports: true, canReadFinance: true, canAudit: true }
          : form.permissions,
      };
      if (!isAuditSelected) {
        if (form.planTitle.trim()) {
          payload.workPlan = { title: form.planTitle.trim(), description: form.planDesc.trim() || undefined };
        }
        if (form.taskTitle.trim()) {
          payload.task = {
            title: form.taskTitle.trim(),
            dueDate: form.taskDue || undefined,
            priority: form.taskPriority,
          };
        }
      }
      await v2Api("/api/organization/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setModalOpen(false);
      setNotice(tp("savedNotice"));
      await load();
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : t("saveFailed"));
    } finally {
      setSaving(false);
      setBusy(false);
    }
  }

  async function removeAssignment(assignment: Assignment) {
    if (!window.confirm(tp("confirmRemove"))) return;
    setBusy(true);
    setNotice("");
    setError(false);
    try {
      await v2Api("/api/organization/assignments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: assignment.id }),
      });
      setNotice(tp("removedNotice"));
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function renderUnitCard(unit: Unit) {
    const Icon = ICON_MAP[unit.icon || ""] || Building2;
    const isAudit = unit.code === auditUnitCode;
    return (
      <article
        key={unit.id}
        className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 text-slate-100 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isAudit ? "bg-[#f5ecd6] text-[#8a6a1f]" : "bg-[#e7f0e8] text-[#1a5632]"
                }`}
            >
              <Icon size={18} className="text-white" />
            </span>
            <div>
              <h3 className="text-sm font-black text-white">{unitTitle(unit, locale)}</h3>
              <p className="mt-0.5 text-[10px] font-bold text-emerald-300">{tp(`kinds.${unit.kind}`)}</p>
            </div>
          </div>
          {isAudit && <V2Pill tone="warn">{tp("readOnlyBadge")}</V2Pill>}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">{unit.descriptionAr}</p>
        {isAudit && (
          <p className="mt-2 rounded-xl border border-[#f0e2c0] bg-[#fbf5e6] px-3 py-2 text-[11px] font-bold leading-relaxed text-[#8a6a1f]">
            {tp("auditUnitNote")}
          </p>
        )}

        <div className="mt-3">
          <p className="mb-1.5 text-[10px] font-black text-slate-400">{tp("subCommittees")}</p>
          {unit.subCommittees.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {unit.subCommittees.map((sc) => (
                <span key={sc} className="rounded-lg bg-[#f7f5ef] px-2 py-1 text-[10px] font-bold text-slate-700">
                  {sc}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">{tp("noSubCommittees")}</p>
          )}
        </div>

        {unit.subTabs && unit.subTabs.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-[10px] font-black text-slate-400">{tp("subTabs")}</p>
            <div className="flex flex-wrap gap-1.5">
              {unit.subTabs.map((tab) => (
                <span key={tab} className="rounded-lg bg-[#eef2f7] px-2 py-1 text-[10px] font-bold text-emerald-600">
                  {tab}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] px-2 py-2 text-center">
            <div className="text-base font-black tabular-nums text-emerald-300">{unit.counts.people}</div>
            <div className="text-[10px] font-bold text-slate-500">{tp("peopleCount")}</div>
          </div>
          <div className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] px-2 py-2 text-center">
            <div className="text-base font-black tabular-nums text-emerald-300">{unit.counts.activeWorkPlans}</div>
            <div className="text-[10px] font-bold text-slate-500">{tp("plansCount")}</div>
          </div>
          <div className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] px-2 py-2 text-center">
            <div className="text-base font-black tabular-nums text-emerald-300">{unit.counts.openTasks}</div>
            <div className="text-[10px] font-bold text-slate-500">{tp("tasksCount")}</div>
          </div>
        </div>

        <div className="mt-4 flex-1">
          <p className="mb-1.5 text-[10px] font-bold text-slate-400">{tp("activePlans")}</p>
          {unit.activeWorkPlans.length > 0 ? (
            <ul className="space-y-1.5">
              {unit.activeWorkPlans.slice(0, 3).map((plan) => (
                <li key={plan.id} className="flex items-center gap-2 rounded-lg border border-[#f0ead9] bg-[#fdfcf9] px-2.5 py-1.5 text-[11px] font-bold text-slate-800">
                  <ClipboardList size={12} className="shrink-0 text-[#8a6a1f]" />
                  <span className="truncate text-slate-800">{plan.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-slate-400">{tp("noActivePlans")}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => openAssign(unit.id)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#123b24] px-4 py-2 text-[11px] font-black text-[#123b24] transition-colors hover:bg-[#123b24] hover:text-white"
        >
          <UserPlus size={13} />
          {tp("assignToUnit")}
        </button>

        <a
          href={`/dashboard/v2/offices/${unit.code}`}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[#1a5632] bg-[#1a5632] px-4 py-2 text-[11px] font-black text-white transition-colors hover:bg-[#123b24]"
        >
          <ExternalLink size={13} />
          {tp("offices.openOfficeWorkspace")}
        </a>
      </article>
    );
  }

  return (
    <V2Shell active="/dashboard/v2/organization" section={t("breadcrumbOrganization")}>
      <V2Intro title={tp("title")} note={tp("note")}>
        <div className="flex flex-wrap items-center gap-2">
          <V2PrimaryButton label={tp("assignToUnit")} onClick={() => openAssign()}>
            <Plus size={15} />
          </V2PrimaryButton>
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

      {notice && <V2Message text={notice} />}
      {error && <V2Message text={t("error")} error />}

      {loading ? (
        <V2Message text={t("loading")} />
      ) : (
        <div className="space-y-6">
          {/* ملخص الأرقام */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: tp("totalUnits"), value: summary?.totalUnits ?? units.length, icon: Network },
              { label: tp("governingShort"), value: summary?.governingUnits ?? governing.length, icon: Scale },
              { label: tp("executiveShort"), value: summary?.executiveUnits ?? executive.length, icon: Building2 },
              { label: tp("activeAssignments"), value: summary?.activeAssignments ?? assignments.filter((a) => a.status === "active").length, icon: Users },
              { label: tp("plansCount"), value: summary?.activeWorkPlans ?? units.reduce((acc, u) => acc + u.counts.activeWorkPlans, 0), icon: ClipboardList },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-[#e6ddc9] bg-white px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2 text-[10px] font-black text-[#8a958b]">
                  <stat.icon size={13} className="text-[#8a6a1f]" />
                  {stat.label}
                </div>
                <div className="mt-1 text-2xl font-black tabular-nums text-emerald-600">{stat.value}</div>
              </div>
            ))}
          </div>

          {/* الهيئات القيادية والرقابية */}
          <V2Panel title={tp("governingTitle")} note={`${governing.length} / ${units.length}`}>
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              {governing.map((unit) => renderUnitCard(unit))}
            </div>
          </V2Panel>

          {/* المكاتب التنفيذية */}
          <V2Panel title={tp("executiveTitle")} note={`${executive.length} / ${units.length}`}>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {executive.map((unit) => renderUnitCard(unit))}
            </div>
          </V2Panel>

          {/* جدول التعيينات التنظيمية */}
          <V2Panel title={tp("assignmentsTitle")} note={tp("assignmentsNote")}>
            {assignments.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#9aa399]">{tp("noAssignments")}</p>
            ) : (
              <div className="mt-4 w-full max-w-full overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                      <th className="py-2.5 text-start">{tp("colPerson")}</th>
                      <th className="py-2.5 text-start">{tp("colUnit")}</th>
                      <th className="py-2.5 text-start">{tp("colPosition")}</th>
                      <th className="py-2.5 text-start">{tp("colPermissions")}</th>
                      <th className="py-2.5 text-start">{tp("colStatus")}</th>
                      <th className="py-2.5 text-start">{tp("colActions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((assignment) => {
                      const unit = units.find((u) => u.id === assignment.unitId);
                      const isAuditAssignment = (unit?.code || assignment.unit?.code) === auditUnitCode;
                      const grantedKeys = PERMISSION_KEYS.filter((k) => assignment.permissions?.[k]);
                      return (
                        <tr key={assignment.id} className="border-b border-[#f0ead9] align-top">
                          <td className="py-3 pe-3">
                            <div className="font-black text-[#203026]">{assignment.target.name}</div>
                            <div className="mt-0.5 text-[11px] text-[#8a958b]">
                              {[assignment.target.email, assignment.target.phone].filter(Boolean).join(" · ") || "—"}
                            </div>
                            <div className="mt-1">
                              <V2Pill tone="neutral">{tp(`personTypes.${assignment.targetType}`)}</V2Pill>
                            </div>
                          </td>
                          <td className="py-3 pe-3">
                            <div className="font-bold text-[#203026]">
                              {unit ? unitTitle(unit, locale) : assignment.unit?.nameAr || assignment.unitId}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#8a958b]">
                              {tp(`kinds.${unit?.kind || assignment.unit?.kind || "executive"}`)}
                            </div>
                          </td>
                          <td className="py-3 pe-3">
                            <div className="font-bold text-[#203026]">{localizedPositionFromArabic(assignment.position)}</div>
                            {assignment.title && <div className="mt-0.5 text-[11px] text-[#8a958b]">{assignment.title}</div>}
                          </td>
                          <td className="py-3 pe-3">
                            {isAuditAssignment ? (
                              <V2Pill tone="warn">{tp("readOnlyBadge")}</V2Pill>
                            ) : grantedKeys.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {grantedKeys.map((key) => (
                                  <span key={key} className="rounded-md bg-[#f7f5ef] px-1.5 py-0.5 text-[10px] font-bold text-[#4d5a50]">
                                    {tp(`permissions.${key}`)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#9aa399]">{tp("noPermission")}</span>
                            )}
                          </td>
                          <td className="py-3 pe-3">
                            <V2Pill tone={assignment.status === "active" ? "good" : "neutral"}>
                              {assignment.status === "active" ? tp("activeStatus") : tp("inactiveStatus")}
                            </V2Pill>
                          </td>
                          <td className="py-3">
                            <V2IconButton label={tp("remove")} onClick={() => void removeAssignment(assignment)} danger disabled={busy}>
                              <Trash2 size={13} />
                            </V2IconButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </V2Panel>
        </div>
      )}

      {/* نافذة التعيين */}
      {modalOpen && (
        <V2Dialog title={tp("assignTitle")} closeLabel={t("close")} onClose={() => setModalOpen(false)}>
          <form onSubmit={(e) => void submitAssignment(e)}>
            <V2Field label={tp("unitLabel")}>
              <select value={form.unitId} onChange={(e) => updateUnit(e.target.value)} className={inputClass} required>
                <optgroup label={tp("governingTitle")}>
                  {governing.map((u) => (
                    <option key={u.id} value={u.id}>{unitTitle(u, locale)}</option>
                  ))}
                </optgroup>
                <optgroup label={tp("executiveTitle")}>
                  {executive.map((u) => (
                    <option key={u.id} value={u.id}>{unitTitle(u, locale)}</option>
                  ))}
                </optgroup>
              </select>
            </V2Field>

            {isAuditSelected && (
              <p className="mb-4 flex items-start gap-2 rounded-xl border border-[#f0e2c0] bg-[#fbf5e6] px-3 py-2 text-[11px] font-bold leading-relaxed text-[#8a6a1f]">
                <Lock size={13} className="mt-0.5 shrink-0" />
                {tp("auditReadOnlyNote")}
              </p>
            )}

            <V2Field label={tp("personLabel")}>
              <div className="mb-2 grid grid-cols-[1fr_auto] gap-2">
                <input
                  value={candidateQuery}
                  onChange={(e) => setCandidateQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void loadCandidates(candidateQuery, candidateType);
                    }
                  }}
                  placeholder={tp("searchPlaceholder")}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => void loadCandidates(candidateQuery, candidateType)}
                  disabled={candidatesLoading}
                  className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-2 text-xs font-black text-[#123b24] hover:bg-[#f5ecd6] disabled:opacity-50"
                >
                  {tp("searchButton")}
                </button>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {(["all", "user", "member", "volunteer"] as const).map((type) => {
                  const active = candidateType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setCandidateType(type);
                        void loadCandidates(candidateQuery, type);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-black transition-colors ${active
                        ? "border-[#1a5632] bg-[#1a5632] text-white"
                        : "border-[#e6ddc9] bg-white text-[#6f7a70] hover:bg-[#f5ecd6]"
                        }`}
                    >
                      {type === "all" ? tp("personTypeAll") : tp(`personTypes.${type}`)}
                    </button>
                  );
                })}
              </div>
              <select
                value={form.targetId ? `${form.targetType}:${form.targetId}` : ""}
                onChange={(e) => selectCandidate(e.target.value)}
                className={inputClass}
                required
              >
                <option value="">
                  {candidatesLoading ? t("loading") : candidates.length === 0 ? tp("noCandidates") : tp("candidatePlaceholder")}
                </option>
                {candidates.map((c) => (
                  <option key={`${c.targetType}:${c.targetId}`} value={`${c.targetType}:${c.targetId}`}>
                    {`${c.name}${c.email ? ` — ${c.email}` : c.phone ? ` — ${c.phone}` : ""} (${tp(`personTypes.${c.targetType}`)})`}
                  </option>
                ))}
              </select>
            </V2Field>

            <V2Field label={tp("positionLabel")}>
              <select value={form.positionKey} onChange={(e) => updatePosition(e.target.value)} className={inputClass} required>
                {positions.length > 0 ? (
                  positions.map((p) => (
                    <option key={p.key} value={p.key}>{positionLabel(p.key)}</option>
                  ))
                ) : (
                  POSITION_KEYS.map((key) => (
                    <option key={key} value={key}>{positionLabel(key)}</option>
                  ))
                )}
              </select>
            </V2Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <V2Field label={tp("customTitleLabel")}>
                <input
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder={tp("customTitlePlaceholder")}
                  className={inputClass}
                />
              </V2Field>
              <V2Field label={tp("notesLabel")}>
                <input
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className={inputClass}
                />
              </V2Field>
            </div>

            <V2Field label={tp("permissionsLabel")} hint={tp("permissionsHint")}>
              <div className="grid gap-2 rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3 sm:grid-cols-2">
                {PERMISSION_KEYS.map((key) => {
                  const locked = isAuditSelected && WRITE_PERMISSION_KEYS.includes(key);
                  return (
                    <label
                      key={key}
                      className={`flex items-center gap-2 text-[11px] font-bold ${locked ? "cursor-not-allowed text-[#b8bfb6]" : "cursor-pointer text-[#203026]"
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form.permissions[key])}
                        disabled={locked}
                        onChange={() => togglePermission(key)}
                        className="h-4 w-4 accent-[#1a5632]"
                      />
                      {tp(`permissions.${key}`)}
                    </label>
                  );
                })}
              </div>
            </V2Field>

            {!isAuditSelected && (
              <>
                <div className="mb-4 rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3">
                  <p className="mb-2 text-xs font-black text-[#123b24]">{tp("routePlanLabel")}</p>
                  <V2Field label={t("pages.tasks.fields.title")}>
                    <input
                      value={form.planTitle}
                      onChange={(e) => setForm((prev) => ({ ...prev, planTitle: e.target.value }))}
                      placeholder={tp("planTitlePlaceholder")}
                      className={inputClass}
                    />
                  </V2Field>
                  <V2Field label={t("pages.tasks.fields.description")}>
                    <textarea
                      rows={2}
                      value={form.planDesc}
                      onChange={(e) => setForm((prev) => ({ ...prev, planDesc: e.target.value }))}
                      placeholder={tp("planDescPlaceholder")}
                      className={inputClass}
                    />
                  </V2Field>
                </div>

                <div className="mb-4 rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3">
                  <p className="mb-2 text-xs font-black text-[#123b24]">{tp("routeTaskLabel")}</p>
                  <V2Field label={t("pages.tasks.fields.title")}>
                    <input
                      value={form.taskTitle}
                      onChange={(e) => setForm((prev) => ({ ...prev, taskTitle: e.target.value }))}
                      placeholder={tp("taskTitlePlaceholder")}
                      className={inputClass}
                    />
                  </V2Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <V2Field label={tp("taskDueLabel")}>
                      <input
                        type="date"
                        value={form.taskDue}
                        onChange={(e) => setForm((prev) => ({ ...prev, taskDue: e.target.value }))}
                        className={inputClass}
                      />
                    </V2Field>
                    <V2Field label={tp("taskPriorityLabel")}>
                      <select
                        value={form.taskPriority}
                        onChange={(e) => setForm((prev) => ({ ...prev, taskPriority: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="low">{tp("priorityLow")}</option>
                        <option value="medium">{tp("priorityMedium")}</option>
                        <option value="high">{tp("priorityHigh")}</option>
                      </select>
                    </V2Field>
                  </div>
                </div>
              </>
            )}

            {formError && <V2FormError text={formError} />}
            <V2FormActions
              saveLabel={tp("saveAssignment")}
              cancelLabel={t("cancel")}
              busy={saving || busy}
              onCancel={() => setModalOpen(false)}
            />
          </form>
        </V2Dialog>
      )}
    </V2Shell>
  );
}
