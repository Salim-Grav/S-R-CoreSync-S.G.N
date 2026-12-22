import {
  EMPTY_PERMISSION_FLAGS,
  FULL_PERMISSION_FLAGS,
  PERMISSION_FLAG_KEYS,
  type PermissionFlagKey,
  type UserPermissionFlags,
} from "./org-rbac";

export { PERMISSION_FLAG_KEYS, type PermissionFlagKey, type UserPermissionFlags };

/**
 * الصلاحيات الوظيفية في مسارات الـ API (تُفحص عبر البنية الجديدة:
 * مستوى الدور 0..3 + مصفوفة الصلاحيات السبعة المباشرة في UserPermission).
 */
export type Permission =
  | "news.create" | "news.edit" | "news.delete" | "news.publish" | "news.feature"
  | "events.create" | "events.edit" | "events.delete" | "events.publish"
  | "tasks.create" | "tasks.edit" | "tasks.delete" | "tasks.assign"
  | "work_plans.create" | "work_plans.edit" | "work_plans.delete"
  | "comments.approve" | "comments.delete" | "comments.manage"
  | "ads.create" | "ads.edit" | "ads.delete"
  | "surveys.create" | "surveys.edit" | "surveys.delete" | "surveys.view_results"
  | "media.upload" | "media.delete"
  | "pages.create" | "pages.edit" | "pages.delete" | "pages.publish"
  | "users.view" | "users.edit_role" | "users.delete"
  | "settings.view" | "settings.edit" | "settings.manage"
  | "membership_cards.view" | "membership_cards.manage"
  | "departments.manage"
  | "organization.view" | "organization.manage" | "organization.assign"
  | "volunteers.view" | "volunteers.manage"
  | "subscribers.view" | "subscribers.export"
  | "landing.create" | "landing.edit" | "landing.delete" | "landing.publish"
  | "regulations.edit"
  | "faqs.manage"
  | "audit.view";

/** خريطة ربط الصلاحيات التفصيلية بالحقول السبعة في `UserPermission` (أو القيادة فقط لـ `ownerOnly`). */
export const PERMISSION_TO_FLAG: Record<Permission, PermissionFlagKey | "ownerOnly"> = {
  "news.create": "canWriteContent",
  "news.edit": "canWriteContent",
  "news.delete": "canApprovePublish",
  "news.publish": "canApprovePublish",
  "news.feature": "canApprovePublish",
  "pages.create": "canWriteContent",
  "pages.edit": "canWriteContent",
  "pages.delete": "canApprovePublish",
  "pages.publish": "canApprovePublish",
  "media.upload": "canWriteContent",
  "media.delete": "canApprovePublish",
  "landing.create": "canWriteContent",
  "landing.edit": "canWriteContent",
  "landing.delete": "canApprovePublish",
  "landing.publish": "canApprovePublish",
  "comments.approve": "canWriteContent",
  "comments.delete": "canApprovePublish",
  "comments.manage": "canApprovePublish",
  "tasks.create": "canAssignTasks",
  "tasks.edit": "canAssignTasks",
  "tasks.delete": "canAssignTasks",
  "tasks.assign": "canAssignTasks",
  "work_plans.create": "canCreateWorkPlans",
  "work_plans.edit": "canCreateWorkPlans",
  "work_plans.delete": "canCreateWorkPlans",
  "events.create": "canCreateWorkPlans",
  "events.edit": "canCreateWorkPlans",
  "events.delete": "canCreateWorkPlans",
  "events.publish": "canApprovePublish",
  "surveys.create": "canCreateWorkPlans",
  "surveys.edit": "canCreateWorkPlans",
  "surveys.delete": "canCreateWorkPlans",
  "surveys.view_results": "canViewReports",
  "regulations.edit": "canCreateWorkPlans",
  "faqs.manage": "canCreateWorkPlans",
  "users.view": "canManageDepartmentMembers",
  "users.edit_role": "canManageDepartmentMembers",
  "users.delete": "canManageDepartmentMembers",
  "volunteers.view": "canManageDepartmentMembers",
  "volunteers.manage": "canManageDepartmentMembers",
  "subscribers.view": "canViewReports",
  "subscribers.export": "canViewReports",
  "audit.view": "canViewReports",
  "settings.view": "ownerOnly",
  "settings.edit": "ownerOnly",
  "settings.manage": "ownerOnly",
  "membership_cards.view": "canManageMembershipCards",
  "membership_cards.manage": "canManageMembershipCards",
  "departments.manage": "ownerOnly",
  "organization.view": "canViewReports",
  "organization.manage": "canManageDepartmentMembers",
  "organization.assign": "canManageDepartmentMembers",
  "ads.create": "ownerOnly",
  "ads.edit": "ownerOnly",
  "ads.delete": "ownerOnly",
};

export interface RbacSubject {
  roleLevel?: number | null;
  role?: string | null;
  status?: string | null;
  isSystemOwner?: boolean | null;
  flags?: Partial<UserPermissionFlags> | null;
}

export function resolveFlags(subject: RbacSubject): UserPermissionFlags {
  if (subject.status && subject.status !== "active") {
    return { ...EMPTY_PERMISSION_FLAGS };
  }
  const level = subject.roleLevel ?? (subject.role === "admin" ? 1 : subject.role === "editor" ? 2 : 3);
  if (subject.isSystemOwner || level <= 1 || subject.role === "admin") {
    return { ...FULL_PERMISSION_FLAGS };
  }
  return {
    canManageDepartmentMembers: Boolean(subject.flags?.canManageDepartmentMembers),
    canCreateWorkPlans: Boolean(subject.flags?.canCreateWorkPlans),
    canAssignTasks: Boolean(subject.flags?.canAssignTasks),
    canWriteContent: Boolean(subject.flags?.canWriteContent),
    canApprovePublish: Boolean(subject.flags?.canApprovePublish),
    canViewReports: Boolean(subject.flags?.canViewReports),
    canManageMembershipCards: Boolean(subject.flags?.canManageMembershipCards),
  };
}

export function hasFlag(subject: RbacSubject, flag: PermissionFlagKey): boolean {
  return resolveFlags(subject)[flag];
}

export function hasCapability(subject: RbacSubject, permission: Permission): boolean {
  if (subject.status && subject.status !== "active") return false;
  const level = subject.roleLevel ?? (subject.role === "admin" ? 1 : subject.role === "editor" ? 2 : 3);
  if (subject.isSystemOwner || level <= 1 || subject.role === "admin") return true;

  const required = PERMISSION_TO_FLAG[permission];
  if (!required || required === "ownerOnly") return false;
  return Boolean(subject.flags?.[required]);
}

/**
 * يحسب اتحاد (UNION) جميع الصلاحيات من جميع التعيينات النشطة للمستخدم.
 * يُستخدم عندما يكون للمستخدم مناصب متعددة في مكاتب مختلفة.
 * يدمج الصلاحيات من UserPermission.flags ومن جميع UnitAssignment.permissions النشطة.
 */
export function resolveUnionFlags(
  baseFlags: Partial<UserPermissionFlags> | null | undefined,
  assignmentFlagsList: Array<Record<string, boolean> | null | undefined>
): UserPermissionFlags {
  const result: UserPermissionFlags = { ...EMPTY_PERMISSION_FLAGS };

  // ابدأ من الأعلام الأساسية للمستخدم (إن وجدت)
  if (baseFlags) {
    for (const key of PERMISSION_FLAG_KEYS) {
      if (baseFlags[key]) result[key] = true;
    }
  }

  // ادمج أعلام كل تعيين نشط (UNION)
  for (const flags of assignmentFlagsList) {
    if (!flags) continue;
    for (const key of PERMISSION_FLAG_KEYS) {
      if (flags[key]) result[key] = true;
    }
  }

  return result;
}

/**
 * يتحقق من وجود صلاحية معينة في اتحاد الصلاحيات (من UserPermission + جميع التعيينات النشطة).
 */
export function hasCapabilityUnion(
  subject: RbacSubject,
  permission: Permission,
  assignmentFlagsList: Array<Record<string, boolean> | null | undefined> = []
): boolean {
  if (subject.status && subject.status !== "active") return false;
  const level = subject.roleLevel ?? (subject.role === "admin" ? 1 : subject.role === "editor" ? 2 : 3);
  if (subject.isSystemOwner || level <= 1 || subject.role === "admin") return true;

  const required = PERMISSION_TO_FLAG[permission];
  if (!required || required === "ownerOnly") return false;

  const union = resolveUnionFlags(subject.flags, assignmentFlagsList);
  return Boolean(union[required]);
}
