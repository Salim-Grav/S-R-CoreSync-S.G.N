import { prisma } from "@/lib/db";

export const DEFAULT_SUB_ROLE_TITLE = "عضو منتسب"; // i18n-ignore

export const CORE_DEPARTMENTS = [
  { id: "dept_board", slug: "board", nameAr: "مكتب رئاسة مجلس الإدارة", nameNl: "Voorzitter Raad van Bestuur", nameEn: "Board Chair Office" }, // i18n-ignore
  { id: "dept_finance", slug: "finance", nameAr: "مكتب أمانة السر والمالية", nameNl: "Secretariaat & Financiën", nameEn: "Secretariat & Finance Office" }, // i18n-ignore
  { id: "dept_media", slug: "media", nameAr: "مكتب الإعلام", nameNl: "Mediabureau", nameEn: "Media Office" }, // i18n-ignore
  { id: "dept_org", slug: "org", nameAr: "مكتب العلاقات العامة", nameNl: "Bureau Public Relations", nameEn: "Public Relations Office" }, // i18n-ignore
  { id: "dept_org_women", slug: "women_office", nameAr: "مكتب المرأة", nameNl: "Vrouwenbureau", nameEn: "Women Office" }, // i18n-ignore
  { id: "dept_tech", slug: "tech", nameAr: "المكتب التقني", nameNl: "Technologiebureau", nameEn: "Technical Office" }, // i18n-ignore
  { id: "dept_events", slug: "events", nameAr: "مكتب النشاطات والشباب", nameNl: "Bureau Activiteiten & Jeugd", nameEn: "Activities & Youth Office" }, // i18n-ignore
] as const;

export const ROLE_LEVELS = {
  DEVELOPER: 0,
  LEADERSHIP: 1,
  DEPARTMENT_HEAD: 2,
  MEMBER: 3,
} as const;

export type RoleLevel = 0 | 1 | 2 | 3;

export const USER_STATUSES = ["pending", "active", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const WORK_PLAN_STATUSES = ["DRAFT", "BOARD_VOTING", "PENDING_CHAIR_APPROVAL", "APPROVED", "CHANGES_REQUESTED", "REJECTED", "draft", "active", "completed"] as const;
export type WorkPlanStatus = (typeof WORK_PLAN_STATUSES)[number];

export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const POST_WORKFLOW_STATUSES = ["draft", "pending_media_review", "pending_president_approval", "published", "needs_revision"] as const;
export type PostWorkflowStatus = (typeof POST_WORKFLOW_STATUSES)[number];

export const PERMISSION_FLAG_KEYS = [
  "canManageDepartmentMembers",
  "canCreateWorkPlans",
  "canAssignTasks",
  "canWriteContent",
  "canApprovePublish",
  "canViewReports",
  "canManageMembershipCards",
] as const;

export type PermissionFlagKey = (typeof PERMISSION_FLAG_KEYS)[number];

export type UserPermissionFlags = Record<PermissionFlagKey, boolean>;

export const EMPTY_PERMISSION_FLAGS: UserPermissionFlags = {
  canManageDepartmentMembers: false,
  canCreateWorkPlans: false,
  canAssignTasks: false,
  canWriteContent: false,
  canApprovePublish: false,
  canViewReports: false,
  canManageMembershipCards: false,
};

export const FULL_PERMISSION_FLAGS: UserPermissionFlags = {
  canManageDepartmentMembers: true,
  canCreateWorkPlans: true,
  canAssignTasks: true,
  canWriteContent: true,
  canApprovePublish: true,
  canViewReports: true,
  canManageMembershipCards: true,
};

export function normalizeRoleLevel(level: unknown): RoleLevel {
  const n = Number(level);
  if (n === 0 || n === 1 || n === 2 || n === 3) return n;
  return 3;
}

export function roleFromLevel(level: number): "admin" | "editor" | "member" {
  if (level <= 1) return "admin";
  if (level === 2) return "editor";
  return "member";
}

export function levelFromRole(role: string | null | undefined): RoleLevel {
  if (role === "admin") return 1;
  if (role === "editor" || role === "moderator") return 2;
  return 3;
}

export function defaultFlagsForLevel(level: number): UserPermissionFlags {
  if (level <= 1) return { ...FULL_PERMISSION_FLAGS };
  if (level === 2) {
    return {
      canManageDepartmentMembers: true,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canWriteContent: true,
      canApprovePublish: false,
      canViewReports: true,
      // إدارة بطاقات العضوية صلاحية حساسة لا تُمنح تلقائياً لرؤساء الأقسام
      canManageMembershipCards: false,
    };
  }
  return { ...EMPTY_PERMISSION_FLAGS };
}

export function normalizeTaskStatus(status?: string | null): TaskStatus {
  const v = (status || "").toLowerCase();
  if (v === "in_progress" || v === "doing") return "in_progress";
  if (v === "review") return "review";
  if (v === "done" || v === "completed" || v === "closed") return "done";
  return "todo";
}

export interface HierarchyActor {
  id: string;
  roleLevel: number;
  departmentId: string | null;
  isSystemOwner: boolean;
  canManageDepartmentMembers: boolean;
}

export interface HierarchyTarget {
  id: string;
  roleLevel: number;
  departmentId: string | null;
  isSystemOwner: boolean;
}

/**
 * قواعد التسلسل الهرمي لإدارة المستخدمين (تطابق قواعد assignMemberRole):
 * - المطور الجذر / مالك النظام (0 / isSystemOwner) يتحكم بالجميع.
 * - القيادة (1) تدير من هم أقل من المستوى 0 ولا تعدّل المالك.
 * - مدير المكتب (2) مع صلاحية إدارة أعضاء المكتب يدير فقط أعضاء مكتبه بمستوى 3 ولا يرفّع أحداً فوق 3.
 */
export function canActorManageTarget(
  actor: HierarchyActor,
  target: HierarchyTarget,
  requestedLevel?: number,
  requestedDepartmentId?: string | null
): boolean {
  if (actor.isSystemOwner || actor.roleLevel === 0) return true;

  if (target.isSystemOwner || target.roleLevel === 0) return false;
  if (requestedLevel !== undefined && requestedLevel < actor.roleLevel) return false;

  if (actor.roleLevel === 1) return true;

  if (!actor.canManageDepartmentMembers) return false;
  if (!actor.departmentId || target.departmentId !== actor.departmentId) return false;
  if (requestedDepartmentId !== undefined && requestedDepartmentId !== actor.departmentId) return false;
  if (actor.roleLevel === 2) {
    if (requestedLevel !== undefined && requestedLevel < 3) return false;
    return target.roleLevel > 2;
  }
  return target.roleLevel > actor.roleLevel;
}

/** يضمن وجود المكاتب الستة الأساسية دائماً (idempotent). */
export async function ensureCoreDepartments() {
  for (const dept of CORE_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { slug: dept.slug },
      update: {},
      create: dept,
    });
  }
}
