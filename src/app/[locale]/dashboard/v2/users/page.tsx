"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocalizedDigits } from "@/lib/language-guard";
import {
  PERMISSION_FLAG_KEYS,
  type PermissionFlagKey,
  type UserPermissionFlags,
} from "@/lib/permissions";
import {
  EMPTY_PERMISSION_FLAGS,
  defaultFlagsForLevel,
} from "@/lib/org-rbac";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill } from "@/components/dashboard/v2-ui";
import {
  V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
  v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import { KeyRound, Plus, RefreshCw, Search, Send, ShieldCheck, Trash2 } from "lucide-react";
import { TECH_SUPERVISOR_EMAIL } from "@/lib/rbac-roles";
import { InvitationDialog } from "@/components/dashboard/invitation-dialog";

type Department = { id: string; slug: string; nameAr: string; nameNl: string; nameEn: string };

type UserItem = {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  departmentId?: string | null;
  roleLevel: number;
  subRoleTitle: string;
  status: string;
  isSystemOwner: boolean;
  membershipType?: string;
  freeUsesCount?: number;
  membershipExpiresAt?: string | null;
  lastLoginAt?: string | null;
  provider?: string | null;
  createdAt: string;
  department?: Department | null;
  permissions?: UserPermissionFlags | null;
};

type NewUserForm = {
  name: string;
  email: string;
  password: string;
  departmentId: string;
  roleLevel: number;
  subRoleTitle: string;
  status: string;
};

function deptTitle(d: { nameAr: string; nameNl: string; nameEn: string }, locale: string) {
  if (locale === "nl") return d.nameNl;
  if (locale === "en") return d.nameEn;
  return d.nameAr;
}

function isTechSupervisor(email: string | null | undefined) {
  return !!email && email.trim().toLowerCase() === TECH_SUPERVISOR_EMAIL;
}

function statusTone(status: string) {
  if (status === "active") return "good" as const;
  if (status === "suspended") return "bad" as const;
  return "warn" as const;
}

export default function V2UsersPage() {
  const t = useTranslations("dashboardV2");
  const tp = useTranslations("dashboardV2.pages.users");
  const tOrg = useTranslations("dashboardV2.org");
  const tsq = useTranslations("serviceQuota");
  const locale = useLocale();

  const [users, setUsers] = useState<UserItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);

  const [permUser, setPermUser] = useState<UserItem | null>(null);
  const [flags, setFlags] = useState<UserPermissionFlags>({ ...EMPTY_PERMISSION_FLAGS });
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState<NewUserForm>({
    name: "",
    email: "",
    password: "",
    departmentId: "",
    roleLevel: 3,
    subRoleTitle: "",
    status: "active",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (query.trim()) params.set("search", query.trim());
      if (deptFilter) params.set("departmentId", deptFilter);
      const [usersData, deptData] = await Promise.all([
        v2Api<{ users?: UserItem[]; total?: number }>(`/api/users?${params.toString()}`),
        v2Api<{ departments?: Department[] }>("/api/departments"),
      ]);
      setUsers(usersData.users ?? []);
      setUsersTotal(usersData.total ?? 0);
      setDepartments(deptData.departments ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [query, deptFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function patchUser(user: UserItem, patch: Record<string, unknown>) {
    setBusy(true);
    setError(false);
    try {
      await v2Api("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, ...patch }),
      });
      await loadData();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function removeUser(user: UserItem) {
    if (!window.confirm(t("confirmDelete"))) return;
    setBusy(true);
    try {
      await v2Api("/api/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id }),
      });
      await loadData();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function openPerms(user: UserItem) {
    setBusy(true);
    setFormError("");
    try {
      const data = await v2Api<{ flags: UserPermissionFlags }>(`/api/users/${user.id}/permissions`);
      setFlags({ ...EMPTY_PERMISSION_FLAGS, ...data.flags });
      setPermUser(user);
    } catch {
      setFlags({ ...defaultFlagsForLevel(user.roleLevel) });
      setPermUser(user);
    } finally {
      setBusy(false);
    }
  }

  async function savePerms(event: React.FormEvent) {
    event.preventDefault();
    if (!permUser) return;
    setBusy(true);
    setFormError("");
    try {
      await v2Api(`/api/users/${permUser.id}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flags }),
      });
      setPermUser(null);
      await loadData();
    } catch {
      setFormError(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function submitNewUser(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await v2Api("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newUser,
          departmentId: newUser.departmentId || null,
          permissions: defaultFlagsForLevel(newUser.roleLevel),
        }),
      });
      setCreating(false);
      setNewUser({
        name: "",
        email: "",
        password: "",
        departmentId: "",
        roleLevel: 3,
        subRoleTitle: "",
        status: "active",
      });
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <V2Shell active="/dashboard/v2/users" section={t("breadcrumbUsers")}>
      <V2Intro title={tp("title")} note={tp("note")}>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 shadow-sm"
          >
            <option value="">{tOrg("fields.allDepartments")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
            ))}
          </select>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
            <Search size={15} className="text-[#8a6a1f]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tp("searchPlaceholder")}
              className="w-36 bg-transparent text-xs outline-none"
            />
          </div>
          <V2PrimaryButton label={tOrg("fields.createUser")} onClick={() => { setFormError(""); setCreating(true); }}>
            <Plus size={15} />
          </V2PrimaryButton>
          <V2PrimaryButton label={tp("inviteQuick") || "دعوة وتواصل سريع"} onClick={() => setInviteOpen(true)}>
            <Send size={15} />
          </V2PrimaryButton>
          <button
            onClick={() => void loadData()}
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
        <V2Panel>
          <p className="mb-4 text-xs font-black text-[#1a5632]">
            {tp("total")}: {formatLocalizedDigits(usersTotal, locale)}
          </p>
          {users.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9aa399]">{tp("emptyUsers")}</p>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
                    <th className="py-2.5 text-start">{tp("table.name")}</th>
                    <th className="py-2.5 text-start">{tp("table.email")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.department")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.roleLevel")}</th>
                    <th className="py-2.5 text-start">{tOrg("fields.status")}</th>
                    <th className="py-2.5 text-start">{tsq("membershipColumn")}</th>
                    <th className="py-2.5 text-start">{tp("table.provider")}</th>
                    <th className="py-2.5 text-start">{tp("table.lastLogin")}</th>
                    <th className="py-2.5 text-start">{tp("table.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b border-[#f0ead9]">
                      <td className="py-3.5">
                        <div className="flex items-center gap-1.5 font-bold text-[#203026]">
                          {user.isSystemOwner && <ShieldCheck size={14} className="text-[#8a6a1f]" />}
                          <span>{user.name || "—"}</span>
                        </div>
                        <p className="text-[10px] text-[#8a958b]">
                          {isTechSupervisor(user.email) ? t("techSupervisor") : user.subRoleTitle}
                        </p>
                      </td>
                      <td className="py-3.5 text-xs text-[#6f7a70]" dir="ltr">{user.email || "—"}</td>
                      <td className="py-3.5">
                        <select
                          disabled={busy}
                          value={user.departmentId || ""}
                          onChange={(e) => void patchUser(user, { departmentId: e.target.value || null })}
                          className="rounded-lg border border-[#e6ddc9] bg-white px-2 py-1 text-[11px] font-bold text-[#203026]"
                        >
                          <option value="">{tOrg("fields.unassignedDept")}</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5">
                        <select
                          disabled={busy || user.isSystemOwner}
                          value={String(user.roleLevel ?? 3)}
                          onChange={(e) => void patchUser(user, { roleLevel: Number(e.target.value) })}
                          className="rounded-lg border border-[#e6ddc9] bg-white px-2 py-1 text-[11px] font-black text-[#1a5632]"
                        >
                          {(["0", "1", "2", "3"] as const).map((lvl) => (
                            <option key={lvl} value={lvl}>{tOrg(`levels.${lvl}`)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5">
                        <div className="flex items-center gap-1.5">
                          <V2Pill tone={statusTone(user.status)}>{tOrg(`statuses.${user.status}`)}</V2Pill>
                          <select
                            disabled={busy || user.isSystemOwner}
                            value={user.status || "active"}
                            onChange={(e) => void patchUser(user, { status: e.target.value })}
                            className="rounded-lg border border-[#e6ddc9] bg-white px-1.5 py-0.5 text-[10px] text-[#4d5a50]"
                          >
                            {(["pending", "active", "suspended"] as const).map((st) => (
                              <option key={st} value={st}>{tOrg(`statuses.${st}`)}</option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="py-3.5">
                        <div className="flex flex-col gap-1">
                          <select
                            disabled={busy}
                            value={user.membershipType || "free_trial"}
                            onChange={(e) => void patchUser(user, { membershipType: e.target.value })}
                            className="rounded-lg border border-[#e6ddc9] bg-white px-2 py-1 text-[10px] font-bold text-[#203026]"
                          >
                            <option value="free_trial">{tsq("freeTrialOption")}</option>
                            <option value="active_member">{tsq("activeMemberOption")}</option>
                            <option value="expired">{tsq("expiredOption")}</option>
                          </select>
                          {user.membershipExpiresAt && (
                            <span className="text-[10px] text-[#6f7a70]">
                              {tsq("expiresAtLabel")}:{" "}
                              {formatLocalizedDigits(user.membershipExpiresAt.slice(0, 10), locale)}
                            </span>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#6f7a70]">
                            <span>
                              {formatLocalizedDigits(`${user.freeUsesCount ?? 0}/3`, locale)} {tsq("usesUnit")}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void patchUser(user, { activateMonths: 12 })}
                              className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-[#1a5632] hover:bg-emerald-100"
                            >
                              {tsq("activate12Months")}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void patchUser(user, { activateMonths: 1 })}
                              className="rounded bg-[#f5ecd6] px-1.5 py-0.5 font-bold text-[#8a6a1f] hover:bg-[#eadab6]"
                            >
                              {tsq("activate1Month")}
                            </button>
                            {(user.freeUsesCount ?? 0) > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void patchUser(user, { freeUsesCount: 0 })}
                                className="rounded bg-[#f5ecd6] px-1.5 py-0.5 font-bold text-[#8a6a1f] hover:bg-[#eadab6]"
                              >
                                {tsq("resetUses")}
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 text-xs text-[#6f7a70]">
                        {user.provider ? (
                          <span className="flex items-center gap-1">
                            {user.provider === "google" && <span className="w-3 h-3 rounded-full bg-[#4285F4]" />}
                            {user.provider === "facebook" && <span className="w-3 h-3 rounded-full bg-[#1877F2]" />}
                            {user.provider === "credentials" && <span className="w-3 h-3 rounded-full bg-[#6f7a70]" />}
                            {user.provider}
                          </span>
                        ) : (
                          <span className="text-[#9aa399]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 text-xs text-[#6f7a70]">
                        {user.lastLoginAt ? formatLocalizedDigits(user.lastLoginAt.slice(0, 16), locale) : <span className="text-[#9aa399]">—</span>}
                      </td>
                      <td className="py-3.5">
                        <div className="flex items-center gap-1.5">
                          <V2IconButton label={tp("permissions")} onClick={() => void openPerms(user)} disabled={busy}>
                            <KeyRound size={13} />
                          </V2IconButton>
                          {!user.isSystemOwner && (
                            <V2IconButton label={t("delete")} onClick={() => void removeUser(user)} danger disabled={busy}>
                              <Trash2 size={13} />
                            </V2IconButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </V2Panel>
      )}

      {permUser && (
        <V2Dialog title={tp("editPermissions")} closeLabel={t("close")} onClose={() => setPermUser(null)}>
          <form onSubmit={(event) => void savePerms(event)}>
            {formError && <V2FormError text={formError} />}
            <p className="mb-4 text-xs font-bold text-[#203026]">{permUser.name || permUser.email}</p>
            <div className="space-y-3 rounded-xl border border-[#f0ead9] p-4">
              {PERMISSION_FLAG_KEYS.map((key: PermissionFlagKey) => (
                <label key={key} className="flex items-center gap-3 text-xs font-bold text-[#203026]">
                  <input
                    type="checkbox"
                    checked={Boolean(flags[key])}
                    onChange={(e) => setFlags((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="h-4 w-4 accent-[#1a5632]"
                  />
                  {tOrg(`flags.${key}`)}
                </label>
              ))}
            </div>
            <V2FormActions
              saveLabel={t("save")}
              cancelLabel={t("cancel")}
              busy={busy}
              onCancel={() => setPermUser(null)}
            />
          </form>
        </V2Dialog>
      )}

      {creating && (
        <V2Dialog title={tOrg("fields.createUser")} closeLabel={t("close")} onClose={() => setCreating(false)}>
          <form onSubmit={(event) => void submitNewUser(event)}>
            {formError && <V2FormError text={formError} />}
            <V2Field label={tp("table.name")}>
              <input
                required
                value={newUser.name}
                onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                className={v2InputClass}
              />
            </V2Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <V2Field label={tp("table.email")}>
                <input
                  required
                  type="email"
                  dir="ltr"
                  value={newUser.email}
                  onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
              <V2Field label={tOrg("fields.password")}>
                <input
                  required
                  minLength={8}
                  type="password"
                  dir="ltr"
                  value={newUser.password}
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <V2Field label={tOrg("fields.department")}>
                <select
                  value={newUser.departmentId}
                  onChange={(e) => setNewUser((p) => ({ ...p, departmentId: e.target.value }))}
                  className={v2InputClass}
                >
                  <option value="">{tOrg("fields.unassignedDept")}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{deptTitle(d, locale)}</option>
                  ))}
                </select>
              </V2Field>
              <V2Field label={tOrg("fields.roleLevel")}>
                <select
                  value={String(newUser.roleLevel)}
                  onChange={(e) => setNewUser((p) => ({ ...p, roleLevel: Number(e.target.value) }))}
                  className={v2InputClass}
                >
                  {(["1", "2", "3"] as const).map((lvl) => (
                    <option key={lvl} value={lvl}>{tOrg(`levels.${lvl}`)}</option>
                  ))}
                </select>
              </V2Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <V2Field label={tOrg("fields.subRoleTitle")}>
                <input
                  value={newUser.subRoleTitle}
                  onChange={(e) => setNewUser((p) => ({ ...p, subRoleTitle: e.target.value }))}
                  className={v2InputClass}
                />
              </V2Field>
              <V2Field label={tOrg("fields.status")}>
                <select
                  value={newUser.status}
                  onChange={(e) => setNewUser((p) => ({ ...p, status: e.target.value }))}
                  className={v2InputClass}
                >
                  {(["pending", "active", "suspended"] as const).map((st) => (
                    <option key={st} value={st}>{tOrg(`statuses.${st}`)}</option>
                  ))}
                </select>
              </V2Field>
            </div>
            <V2FormActions
              saveLabel={t("save")}
              cancelLabel={t("cancel")}
              busy={busy}
              onCancel={() => setCreating(false)}
            />
          </form>
        </V2Dialog>
      )}

      {inviteOpen && (
        <InvitationDialog
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
          onSent={() => {
            setInviteOpen(false);
          }}
        />
      )}
    </V2Shell>
  );
}
