"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import {
  V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
  v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import { Building2, Calendar, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";

type Department = {
  id: string;
  slug: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  _count?: { users: number; workPlans: number; posts: number };
};

type WorkPlan = {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: string;
  createdAt: string;
  department?: { id: string; nameAr: string; nameNl: string; nameEn: string };
  createdBy?: { id: string; name?: string | null; email?: string | null };
  tasks?: { id: string; status: string }[];
};

type FormState = {
  departmentId: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  status: string;
};

const emptyForm: FormState = {
  departmentId: "",
  title: "",
  description: "",
  startDate: "",
  endDate: "",
  status: "active",
};

function deptTitle(d: { nameAr: string; nameNl: string; nameEn: string }, locale: string) {
  if (locale === "nl") return d.nameNl;
  if (locale === "en") return d.nameEn;
  return d.nameAr;
}

function statusTone(status: string) {
  if (status === "completed") return "good" as const;
  if (status === "draft") return "neutral" as const;
  return "warn" as const;
}

export default function V2WorkPlansPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.workPlans");
  const tOrg = useTranslations("dashboardV2.org");
  const locale = useLocale();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [plans, setPlans] = useState<WorkPlan[]>([]);
  const [selectedDept, setSelectedDept] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<WorkPlan | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [deptRes, planRes] = await Promise.all([
        v2Api<{ departments?: Department[] }>("/api/departments"),
        v2Api<{ plans?: WorkPlan[] }>(selectedDept ? `/api/work-plans?departmentId=${encodeURIComponent(selectedDept)}` : "/api/work-plans"),
      ]);
      setDepartments(deptRes.departments ?? []);
      setPlans(planRes.plans ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [selectedDept]);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setForm({ ...emptyForm, departmentId: selectedDept || departments[0]?.id || "" });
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

  async function save(event: React.FormEvent) {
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

  async function remove(plan: WorkPlan) {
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

      {error ? (
        <V2Message text={t("error")} error />
      ) : loading ? (
        <V2Message text={t("loading")} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((dept) => {
              const active = selectedDept === dept.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => setSelectedDept(active ? "" : dept.id)}
                  className={`rounded-2xl border p-4 text-start transition-all ${
                    active
                      ? "border-[#1a5632] bg-[#1a5632] text-white shadow-md"
                      : "border-[#e6ddc9] bg-white text-[#203026] shadow-sm hover:border-[#c8a84e]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Building2 size={16} className={active ? "text-[#e2c77c]" : "text-[#8a6a1f]"} />
                    <h2 className="text-sm font-black">{deptTitle(dept, locale)}</h2>
                  </div>
                  <div className={`mt-3 flex gap-4 text-[11px] font-bold ${active ? "text-white/80" : "text-[#6f7a70]"}`}>
                    <span>{tp("membersCount")}: {formatLocalizedDigits(dept._count?.users ?? 0, locale)}</span>
                    <span>{tp("plansCount")}: {formatLocalizedDigits(dept._count?.workPlans ?? 0, locale)}</span>
                    <span>{tp("postsCount")}: {formatLocalizedDigits(dept._count?.posts ?? 0, locale)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <V2Panel>
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-black text-[#1a5632]">
                {selectedDept
                  ? deptTitle(departments.find((d) => d.id === selectedDept) || { nameAr: "", nameNl: "", nameEn: "" }, locale)
                  : tOrg("fields.allDepartments")}
              </span>
              {selectedDept && (
                <button
                  type="button"
                  onClick={() => setSelectedDept("")}
                  className="text-xs font-bold text-[#8a6a1f] hover:underline"
                >
                  {tOrg("fields.allDepartments")}
                </button>
              )}
            </div>

            {plans.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#9aa399]">{tp("empty")}</p>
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
                        <V2IconButton label={t("delete")} onClick={() => void remove(plan)} danger disabled={busy}>
                          <Trash2 size={13} />
                        </V2IconButton>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </V2Panel>
        </div>
      )}

      {editing && (
        <V2Dialog
          title={editing === "new" ? tp("createPlan") : tp("editPlan")}
          closeLabel={t("close")}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={(e) => void save(e)}>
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
                  {(["draft", "active", "completed"] as const).map((st) => (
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
