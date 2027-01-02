"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits, hasArabicCharacters } from "@/lib/language-guard";
import {
  sortTasksForBoard,
  taskScheduleState,
  type TaskScheduleState,
} from "@/lib/work-scheduling";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import {
  V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
  v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import { ArrowLeft, ArrowRight, CheckSquare, Download, Pencil, Plus, RefreshCw, Trash2, Users } from "lucide-react";

type Task = {
  id: string;
  planId?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  assignedTo?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  recurrence?: string | null;
  recurrenceUntil?: string | null;
  completedAt?: string | null;
  createdAt: string;
  unitId?: string | null;
  assignmentId?: string | null;
  plan?: { id: string; title: string; unitId?: string | null } | null;
  assignee?: { id: string; name?: string | null; email?: string | null } | null;
  assignment?: { id: string; targetType: string; targetId: string; position: string; title?: string | null } | null;
};

type AccountOption = { id: string; name?: string | null; email?: string | null };
type PlanOption = { id: string; title: string; unitId?: string | null };

type WorkloadMember = {
  assignmentId: string;
  targetType: string;
  targetId: string;
  name: string;
  position: string;
  title?: string | null;
  linkedUserId?: string | null;
  load: { open: number; inProgress: number; review: number; overdue: number; doneLast30: number };
  recommended: boolean;
};

type WorkloadUnit = {
  unitId: string;
  code: string;
  kind: string;
  nameAr: string;
  nameNl?: string | null;
  nameEn?: string | null;
  counts: { open: number; overdue: number; unassigned: number };
  recommendedAssignmentId?: string | null;
  members: WorkloadMember[];
};

type WorkloadResponse = {
  generatedAt: string;
  units: WorkloadUnit[];
  totals: { open: number; overdue: number; unassigned: number };
};

type FormState = {
  title: string;
  description: string;
  priority: string;
  status: string;
  assignedTo: string;
  planId: string;
  unitId: string;
  assignmentId: string;
  startDate: string;
  dueDate: string;
  recurrence: string;
  recurrenceUntil: string;
};

const emptyForm: FormState = {
  title: "",
  description: "",
  priority: "medium",
  status: "todo",
  assignedTo: "",
  planId: "",
  unitId: "",
  assignmentId: "",
  startDate: "",
  dueDate: "",
  recurrence: "none",
  recurrenceUntil: "",
};

const RECURRENCE_OPTIONS = ["none", "daily", "weekly", "biweekly", "monthly"] as const;

function columnOf(status: string): "todo" | "in_progress" | "review" | "done" {
  const value = status.toLowerCase();
  if (value === "in_progress" || value === "doing") return "in_progress";
  if (value === "review") return "review";
  if (value === "done" || value === "completed" || value === "closed") return "done";
  return "todo";
}

function priorityOf(priority: string) {
  const value = priority.toLowerCase();
  if (/high|urgent/.test(value)) return { key: "high", tone: "bad" as const };
  if (/low/.test(value)) return { key: "low", tone: "neutral" as const };
  return { key: "medium", tone: "warn" as const };
}

const SCHEDULE_TONE: Record<TaskScheduleState, "good" | "warn" | "bad" | "neutral"> = {
  done: "neutral",
  overdue: "bad",
  due_soon: "warn",
  scheduled: "good",
  upcoming: "neutral",
  unscheduled: "neutral",
};

function unitTitle(
  unit: { nameAr: string; nameNl?: string | null; nameEn?: string | null; code?: string },
  locale: string
) {
  if (locale === "ar") return unit.nameAr;
  if (locale === "nl") return unit.nameNl || unit.nameEn || unit.code || "";
  return unit.nameEn || unit.nameNl || unit.code || "";
}

export default function V2TasksPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.tasks");
  const tOrg = useTranslations("dashboardV2.org");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<AccountOption[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [workload, setWorkload] = useState<WorkloadResponse | null>(null);
  const [filter, setFilter] = useState<"all" | "overdue" | "unassigned">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");

  const fmt = useCallback((value: number | string) => formatLocalizedDigits(value, locale), [locale]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [taskRes, workloadRes] = await Promise.all([
        v2Api<Task[]>("/api/tasks"),
        v2Api<WorkloadResponse>("/api/tasks/workload").catch(() => null),
      ]);
      setTasks(Array.isArray(taskRes) ? taskRes : []);
      setWorkload(workloadRes);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        const [uRes, pRes] = await Promise.all([
          v2Api<{ users?: AccountOption[] }>("/api/users?limit=200").catch(() => ({ users: [] })),
          v2Api<{ plans?: PlanOption[] }>("/api/work-plans").catch(() => ({ plans: [] })),
        ]);
        setUsers(uRes.users ?? []);
        setPlans(pRes.plans ?? []);
      } catch {
        setUsers([]);
        setPlans([]);
      }
    })();
  }, []);

  const workloadUnits = useMemo(() => workload?.units ?? [], [workload]);

  const assignmentIndex = useMemo(() => {
    const map = new Map<string, { member: WorkloadMember; unit: WorkloadUnit }>();
    for (const unit of workloadUnits) {
      for (const member of unit.members) map.set(member.assignmentId, { member, unit });
    }
    return map;
  }, [workloadUnits]);

  function accountLabel(id: string | null | undefined) {
    if (!id) return tp("unassigned");
    const index = users.findIndex((item) => item.id === id);
    const account = users[index];
    const name = account?.name || "";
    if (hasArabicCharacters(name)) {
      return locale === "ar" ? name : account?.email || id;
    }
    if (locale === "ar") {
      return `${tp("accountFallback")} ${fmt(Math.max(index + 1, 1))}`;
    }
    return name || account?.email || id;
  }

  function memberLabel(name: string, index: number) {
    if (locale === "ar" || !hasArabicCharacters(name)) return name;
    return `${tp("memberFallback")} ${fmt(index + 1)}`;
  }

  function assigneeLabel(task: Task) {
    if (task.assignmentId) {
      const hit = assignmentIndex.get(task.assignmentId);
      if (hit) return memberLabel(hit.member.name, 0);
      if (task.assignment?.title && (locale === "ar" || !hasArabicCharacters(task.assignment.title))) {
        return task.assignment.title;
      }
      return tp("memberFallback");
    }
    if (task.assignedTo) return accountLabel(task.assignedTo);
    if (task.assignee) return accountLabel(task.assignee.id);
    return tp("unassigned");
  }

  function taskUnitLabel(task: Task): string | null {
    const unitId = task.unitId || task.plan?.unitId || null;
    if (!unitId) return null;
    const unit = workloadUnits.find((item) => item.unitId === unitId);
    return unit ? unitTitle(unit, locale) : null;
  }

  function openNew(preset?: { unitId?: string; assignmentId?: string }) {
    setForm({
      ...emptyForm,
      unitId: preset?.unitId ?? "",
      assignmentId: preset?.assignmentId ?? "",
    });
    setFormError("");
    setEditing("new");
  }

  function openEdit(task: Task) {
    setForm({
      title: task.title,
      description: task.description ?? "",
      priority: /high|urgent/i.test(task.priority) ? "high" : /low/i.test(task.priority) ? "low" : "medium",
      status: columnOf(task.status),
      assignedTo: task.assignedTo ?? "",
      planId: task.planId ?? "",
      unitId: task.unitId ?? "",
      assignmentId: task.assignmentId ?? "",
      startDate: task.startDate ? task.startDate.slice(0, 10) : "",
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
      recurrence: task.recurrence && (RECURRENCE_OPTIONS as readonly string[]).includes(task.recurrence) ? task.recurrence : "none",
      recurrenceUntil: task.recurrenceUntil ? task.recurrenceUntil.slice(0, 10) : "",
    });
    setFormError("");
    setEditing(task);
  }

  function setField(key: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function onSelectPlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    setForm((prev) => ({ ...prev, planId, unitId: plan?.unitId || prev.unitId }));
  }

  function onSelectUnit(unitId: string) {
    setForm((prev) => {
      const hit = prev.assignmentId ? assignmentIndex.get(prev.assignmentId) : undefined;
      const keepAssignment = Boolean(hit && hit.unit.unitId === unitId);
      return { ...prev, unitId, assignmentId: keepAssignment ? prev.assignmentId : "" };
    });
  }

  function onSelectAssignment(assignmentId: string) {
    const hit = assignmentId ? assignmentIndex.get(assignmentId) : undefined;
    setForm((prev) => ({
      ...prev,
      assignmentId,
      unitId: hit ? hit.unit.unitId : prev.unitId,
      // الإسناد التنظيمي يحسم الحساب المرتبط تلقائيًا في الخادم
      assignedTo: assignmentId ? "" : prev.assignedTo,
    }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !editing) return;
    setBusy(true);
    setFormError("");
    try {
      const payload: Record<string, unknown> = {
        title: form.title,
        description: form.description,
        priority: form.priority,
        status: form.status,
        planId: form.planId || null,
        unitId: form.unitId || null,
        assignmentId: form.assignmentId || null,
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
        recurrence: form.recurrence || "none",
        recurrenceUntil: form.recurrence !== "none" && form.recurrenceUntil ? form.recurrenceUntil : null,
      };
      if (form.assignedTo) payload.assignedTo = form.assignedTo;
      else if (!form.assignmentId) payload.assignedTo = null;

      if (editing === "new") {
        await v2Api("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await v2Api("/api/tasks", {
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

  async function remove(task: Task) {
    if (!window.confirm(t("confirmDelete"))) return;
    setBusy(true);
    try {
      await v2Api("/api/tasks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id }),
      });
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    setBusy(true);
    try {
      const res = await fetch("/api/tasks/export-csv", { cache: "no-store" });
      if (!res.ok) throw new Error("export");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "tasks.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function exportXlsx() {
    setBusy(true);
    try {
      const res = await fetch("/api/tasks/export", { cache: "no-store" });
      if (!res.ok) throw new Error("export");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "tasks.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function move(task: Task, status: string) {
    setBusy(true);
    try {
      await v2Api("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status }),
      });
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const columns: { key: "todo" | "in_progress" | "review" | "done"; next?: string }[] = [
    { key: "todo", next: "in_progress" },
    { key: "in_progress", next: "review" },
    { key: "review", next: "done" },
    { key: "done" },
  ];

  const visibleTasks = tasks.filter((task) => {
    if (filter === "overdue") return taskScheduleState(task) === "overdue";
    if (filter === "unassigned") return !task.assignedTo && !task.assignmentId;
    return true;
  });

  return (
    <V2Shell active="/dashboard/v2/tasks" section={t("breadcrumbTasks")}>
      <V2Intro title={tp("title")} note={tp("note")}>
        <div className="flex items-center gap-2">
          <V2PrimaryButton label={tp("createTitle")} onClick={() => openNew()}>
            <Plus size={15} />
          </V2PrimaryButton>
          <button
            type="button"
            onClick={() => void exportCsv()}
            disabled={busy}
            title={tp("exportCsv")}
            aria-label={tp("exportCsv")}
            className="flex items-center gap-1.5 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-[11px] font-black text-[#1a5632] hover:bg-[#e4f0e4] disabled:opacity-50"
          >
            <Download size={13} />
            {tp("exportCsv")}
          </button>
          <button
            type="button"
            onClick={() => void exportXlsx()}
            disabled={busy}
            title={tp("exportXlsx")}
            aria-label={tp("exportXlsx")}
            className="flex items-center gap-1.5 rounded-xl border border-[#d8e6d9] bg-[#f1f8f1] px-3 py-2 text-[11px] font-black text-[#1a5632] hover:bg-[#e4f0e4] disabled:opacity-50"
          >
            <Download size={13} />
            {tp("exportXlsx")}
          </button>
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
      ) : (
        <div className="space-y-6">
          {/* لوحة توزيع المسؤوليات والأحمال */}
          {workload && workload.units.length > 0 && (
            <V2Panel title={tp("workload.title")} note={tp("workload.note")}>
              <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {workload.units.map((unit) => (
                  <div key={unit.unitId} className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-black text-[#203026]">
                        <Users size={14} className="text-[#8a6a1f]" />
                        {unitTitle(unit, locale)}
                      </h3>
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <V2Pill tone="neutral">
                          {tp("workload.open")}: {fmt(unit.counts.open)}
                        </V2Pill>
                        {unit.counts.overdue > 0 && (
                          <V2Pill tone="bad">
                            {tp("workload.overdue")}: {fmt(unit.counts.overdue)}
                          </V2Pill>
                        )}
                        {unit.counts.unassigned > 0 && (
                          <V2Pill tone="warn">
                            {tp("workload.unassigned")}: {fmt(unit.counts.unassigned)}
                          </V2Pill>
                        )}
                      </div>
                    </div>

                    {unit.members.length === 0 ? (
                      <p className="mt-3 text-[11px] text-[#9aa399]">{tp("workload.noMembers")}</p>
                    ) : (
                      <ul className="mt-3 space-y-1.5">
                        {unit.members.map((member, index) => (
                          <li key={member.assignmentId} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex min-w-0 items-center gap-1.5 font-bold text-[#203026]">
                              <span className="truncate">{memberLabel(member.name, index)}</span>
                              {member.recommended && <V2Pill tone="good">{tp("recommendedBadge")}</V2Pill>}
                            </span>
                            <span className="flex shrink-0 items-center gap-2 tabular-nums text-[#6f7a70]">
                              <span>{tp("assignmentLoad", { count: fmt(member.load.open) })}</span>
                              {member.load.overdue > 0 && (
                                <span className="font-black text-[#b42318]">
                                  {tp("workload.overdue")} {fmt(member.load.overdue)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => openNew({ unitId: unit.unitId, assignmentId: member.assignmentId })}
                                title={tp("workload.assignToLeastLoaded")}
                                aria-label={tp("workload.assignToLeastLoaded")}
                                className="rounded-md border border-[#e6ddc9] px-1.5 py-0.5 font-black text-[#1a5632] hover:bg-[#f5ecd6]"
                              >
                                +
                              </button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {unit.recommendedAssignmentId && (
                      <button
                        type="button"
                        onClick={() => openNew({ unitId: unit.unitId, assignmentId: unit.recommendedAssignmentId || "" })}
                        className="mt-3 w-full rounded-lg bg-[#123b24] px-3 py-2 text-[11px] font-black text-white hover:bg-[#1a5632]"
                      >
                        {tp("workload.assignToLeastLoaded")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </V2Panel>
          )}

          {/* فلاتر العرض */}
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "overdue", "unassigned"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-black transition-colors ${filter === key
                  ? "bg-[#123b24] text-white"
                  : "border border-[#e6ddc9] bg-white text-[#6f7a70] hover:bg-[#f5ecd6]"
                  }`}
              >
                {tp(`filters.${key}`)}
              </button>
            ))}
          </div>

          <div className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {columns.map((column) => {
              const items = sortTasksForBoard(
                visibleTasks.filter((task) => columnOf(task.status) === column.key)
              );
              return (
                <section key={column.key} className="rounded-2xl border border-[#e6ddc9] bg-white p-4 shadow-sm">
                  <div className="mb-4 flex items-center justify-between border-b border-[#f0ead9] pb-3">
                    <h2 className="text-sm font-black">{tOrg(`taskStatuses.${column.key}`)}</h2>
                    <span className="rounded-full bg-[#f5ecd6] px-2.5 py-1 text-[10px] font-black text-[#8a6a1f]">
                      {fmt(items.length)}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#9aa399]">{tp("empty")}</p>
                  ) : (
                    <div className="space-y-3">
                      {items.map((task) => {
                        const priority = priorityOf(task.priority);
                        const state = taskScheduleState(task);
                        const recurrence =
                          task.recurrence && task.recurrence !== "none" &&
                            (RECURRENCE_OPTIONS as readonly string[]).includes(task.recurrence)
                            ? task.recurrence
                            : null;
                        const unitLabel = taskUnitLabel(task);
                        return (
                          <article key={task.id} className="rounded-xl border border-[#f0ead9] bg-[#fdfcf9] p-3.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-bold leading-snug text-[#203026]">{task.title}</h3>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <V2Pill tone={priority.tone}>{tp(`priority.${priority.key}`)}</V2Pill>
                                {state !== "done" && (
                                  <V2Pill tone={SCHEDULE_TONE[state]}>
                                    {tp(`schedule.${state === "due_soon" ? "dueSoon" : state}`)}
                                  </V2Pill>
                                )}
                              </div>
                            </div>
                            {task.plan && (
                              <p className="mt-1 text-[10px] font-bold text-[#1a5632]">{task.plan.title}</p>
                            )}
                            {unitLabel && (
                              <p className="mt-0.5 text-[10px] font-bold text-[#8a6a1f]">{unitLabel}</p>
                            )}
                            {task.description && (
                              <p className="mt-2 text-xs leading-relaxed text-[#8a958b]">{task.description}</p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {recurrence && (
                                <span className="rounded-md bg-[#f2f3ef] px-2 py-0.5 text-[10px] font-bold text-[#6f7a70]">
                                  {tp(`recurrences.${recurrence}`)}
                                </span>
                              )}
                              <p className="text-[10px] font-bold text-[#8a6a1f]">
                                {tp("assignedTo", { name: assigneeLabel(task) })}
                              </p>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0ead9] pt-2.5">
                              <span className="text-[10px] tabular-nums text-[#9aa399]">
                                {fmt((task.dueDate || task.createdAt).slice(0, 10))}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <V2IconButton label={t("edit")} onClick={() => openEdit(task)} disabled={busy}>
                                  <Pencil size={13} />
                                </V2IconButton>
                                <V2IconButton label={t("delete")} onClick={() => void remove(task)} danger disabled={busy}>
                                  <Trash2 size={13} />
                                </V2IconButton>
                                {column.next && (
                                  <button
                                    disabled={busy}
                                    onClick={() => void move(task, column.next!)}
                                    className="flex items-center gap-1 text-[11px] font-black text-[#1a5632] hover:underline disabled:opacity-50"
                                  >
                                    {tOrg(`taskStatuses.${column.next}`)}
                                    {column.next === "done" ? (
                                      <CheckSquare size={13} />
                                    ) : isRtl ? (
                                      <ArrowLeft size={13} />
                                    ) : (
                                      <ArrowRight size={13} />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {editing && (
        <V2Dialog
          title={editing === "new" ? tp("createTitle") : tp("editTitle")}
          closeLabel={t("close")}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={(event) => void save(event)}>
            {formError && <V2FormError text={formError} />}
            <V2Field label={tp("fields.title")}>
              <input
                required
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                className={v2InputClass}
              />
            </V2Field>
            <V2Field label={tp("fields.description")}>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                className={v2InputClass}
              />
            </V2Field>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <V2Field label={tOrg("fields.workPlan")}>
                <select value={form.planId} onChange={(e) => onSelectPlan(e.target.value)} className={v2InputClass}>
                  <option value="">{tOrg("fields.unassignedDept")}</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </V2Field>
              <V2Field label={tp("fields.unit")}>
                <select value={form.unitId} onChange={(e) => onSelectUnit(e.target.value)} className={v2InputClass}>
                  <option value="">{tOrg("fields.unassignedDept")}</option>
                  {workloadUnits.map((unit) => (
                    <option key={unit.unitId} value={unit.unitId}>{unitTitle(unit, locale)}</option>
                  ))}
                </select>
              </V2Field>
            </div>
            <V2Field label={tp("fields.assignment")}>
              <select value={form.assignmentId} onChange={(e) => onSelectAssignment(e.target.value)} className={v2InputClass}>
                <option value="">{tp("assignmentPlaceholder")}</option>
                {workloadUnits.map((unit) => (
                  <optgroup key={unit.unitId} label={unitTitle(unit, locale)}>
                    {unit.members.map((member, index) => (
                      <option key={member.assignmentId} value={member.assignmentId}>
                        {`${memberLabel(member.name, index)} — ${tp("assignmentLoad", { count: fmt(member.load.open) })}${member.recommended ? ` ★ ${tp("recommendedBadge")}` : ""
                          }`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </V2Field>
            <V2Field label={tp("assignedToLabel")}>
              <select value={form.assignedTo} onChange={(e) => setField("assignedTo", e.target.value)} className={v2InputClass}>
                <option value="">{tp("unassigned")}</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {accountLabel(user.id)}
                  </option>
                ))}
              </select>
            </V2Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <V2Field label={tp("fields.startDate")}>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setField("startDate", e.target.value)}
                  className={v2InputClass}
                />
              </V2Field>
              <V2Field label={tOrg("fields.dueDate")}>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setField("dueDate", e.target.value)}
                  className={v2InputClass}
                />
              </V2Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <V2Field label={tp("fields.priority")}>
                <select value={form.priority} onChange={(e) => setField("priority", e.target.value)} className={v2InputClass}>
                  <option value="low">{tp("priority.low")}</option>
                  <option value="medium">{tp("priority.medium")}</option>
                  <option value="high">{tp("priority.high")}</option>
                </select>
              </V2Field>
              <V2Field label={tp("fields.status")}>
                <select value={form.status} onChange={(e) => setField("status", e.target.value)} className={v2InputClass}>
                  {(["todo", "in_progress", "review", "done"] as const).map((st) => (
                    <option key={st} value={st}>{tOrg(`taskStatuses.${st}`)}</option>
                  ))}
                </select>
              </V2Field>
              <V2Field label={tp("fields.recurrence")}>
                <select value={form.recurrence} onChange={(e) => setField("recurrence", e.target.value)} className={v2InputClass}>
                  {RECURRENCE_OPTIONS.map((rec) => (
                    <option key={rec} value={rec}>{tp(`recurrences.${rec}`)}</option>
                  ))}
                </select>
              </V2Field>
            </div>
            {form.recurrence !== "none" && (
              <V2Field label={tp("fields.recurrenceUntil")}>
                <input
                  type="date"
                  value={form.recurrenceUntil}
                  onChange={(e) => setField("recurrenceUntil", e.target.value)}
                  className={v2InputClass}
                />
              </V2Field>
            )}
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
