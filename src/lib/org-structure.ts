import { prisma } from "@/lib/db";
import seed from "./organization-units.seed.json";

/**
 * الهيكل التنظيمي (SGN): 3 هيئات قيادية/رقابية + 8 مكاتب تنفيذية = 11 وحدة.
 * البيانات العربية للوحدات والمناصب في `organization-units.seed.json` (نفس بذرة الترحيل 0013).
 *
 * الصلاحيات التفصيلية لكل تعيين (UnitPermissionFlags) مستقلة عن حقول UserPermission الستة،
 * وتُدمج معها عند الحساب في كل مسار. أعضاء «لجنة الرقابة الداخلية» للقراءة والتدقيق فقط دائمًا:
 *   computeUnitPermissionFlags تُصفّر أي صلاحية تنفيذية لهم وتُبقي/تمنح canAudit + canViewReports + canReadFinance.
 */

export const ORG_UNIT_KIND_GOVERNING = "governing";
export const ORG_UNIT_KIND_EXECUTIVE = "executive";
export const AUDIT_UNIT_CODE = "internal_audit";
export const AUDIT_UNIT_ID = "unit_internal_audit";

export const UNIT_PERMISSION_KEYS = [
  "canManageUnitMembers",
  "canCreateWorkPlans",
  "canAssignTasks",
  "canViewReports",
  "canReadFinance",
  "canAudit",
] as const;

export type UnitPermissionKey = (typeof UNIT_PERMISSION_KEYS)[number];
export type UnitPermissionFlags = Record<UnitPermissionKey, boolean>;

export const EMPTY_UNIT_PERMISSION_FLAGS: UnitPermissionFlags = {
  canManageUnitMembers: false,
  canCreateWorkPlans: false,
  canAssignTasks: false,
  canViewReports: false,
  canReadFinance: false,
  canAudit: false,
};

export type SeedUnit = {
  id: string;
  code: string;
  kind: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  descriptionAr: string;
  subCommittees: string[];
  subTabs: string[];
  icon: string;
  displayOrder: number;
  departmentId: string;
};

export type UnitPositionDef = { key: string; labelAr: string };

export const UNIT_POSITIONS: UnitPositionDef[] = seed.positions;
export const UNIT_POSITION_LABELS: string[] = seed.positions.map((p) => p.labelAr);
export const UNIT_PERMISSION_LABELS: Record<UnitPermissionKey, string> = seed.permissionLabels as Record<
  UnitPermissionKey,
  string
>;
export const ORG_UNITS_SEED: SeedUnit[] = seed.units as SeedUnit[];

export const GOVERNING_UNITS_SEED: SeedUnit[] = ORG_UNITS_SEED.filter((u) => u.kind === ORG_UNIT_KIND_GOVERNING);
export const EXECUTIVE_UNITS_SEED: SeedUnit[] = ORG_UNITS_SEED.filter((u) => u.kind === ORG_UNIT_KIND_EXECUTIVE);

export function isValidUnitPosition(position: unknown): position is string {
  return typeof position === "string" && UNIT_POSITIONS.some((p) => p.labelAr === position);
}

function positionKeyOf(position: string): string | null {
  return UNIT_POSITIONS.find((p) => p.labelAr === position)?.key ?? null;
}

/** الصلاحيات الافتراضية لمنصب داخل وحدة (قبل أي تخصيص تفصيلي) */
export function defaultPermissionsForPosition(unitCode: string, position: string): UnitPermissionFlags {
  const flags: UnitPermissionFlags = { ...EMPTY_UNIT_PERMISSION_FLAGS };
  const key = positionKeyOf(position);

  if (key === "head") {
    flags.canManageUnitMembers = true;
    flags.canCreateWorkPlans = true;
    flags.canAssignTasks = true;
    flags.canViewReports = true;
  } else if (key === "coordinator") {
    flags.canCreateWorkPlans = true;
    flags.canAssignTasks = true;
    flags.canViewReports = true;
  } else if (key === "office_member" || key === "committee_member") {
    flags.canViewReports = true;
  }

  if (unitCode === "finance" && (key === "head" || key === "coordinator" || key === "office_member")) {
    flags.canReadFinance = true;
  }

  if (unitCode === AUDIT_UNIT_CODE) {
    flags.canManageUnitMembers = false;
    flags.canCreateWorkPlans = false;
    flags.canAssignTasks = false;
    flags.canViewReports = true;
    flags.canReadFinance = true;
    flags.canAudit = true;
  }
  return flags;
}

/** يقرأ JSON الصلاحيات المخزّن بأمان (مفاتيح معروفة وبقيم منطقية فقط) */
export function parseUnitPermissions(raw: string | null | undefined): Partial<UnitPermissionFlags> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Partial<UnitPermissionFlags> = {};
    for (const key of UNIT_PERMISSION_KEYS) {
      if (typeof (parsed as Record<string, unknown>)[key] === "boolean") {
        out[key] = Boolean((parsed as Record<string, unknown>)[key]);
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * يحسب الصلاحيات النهائية لتعيين: افتراضيات المنصب + التخصيص التفصيلي المُرسل،
 * ثم يفرض قيد القراءة والتدقيق فقط على «لجنة الرقابة الداخلية».
 */
export function computeUnitPermissionFlags(opts: {
  unitCode: string;
  position: string;
  raw?: Partial<Record<UnitPermissionKey, unknown>> | null;
}): UnitPermissionFlags {
  const flags = defaultPermissionsForPosition(opts.unitCode, opts.position);
  const raw = opts.raw ?? {};
  for (const key of UNIT_PERMISSION_KEYS) {
    if (typeof raw[key] === "boolean") flags[key] = Boolean(raw[key]);
  }
  if (opts.unitCode === AUDIT_UNIT_CODE) {
    flags.canManageUnitMembers = false;
    flags.canCreateWorkPlans = false;
    flags.canAssignTasks = false;
    flags.canViewReports = true;
    flags.canReadFinance = true;
    flags.canAudit = true;
  }
  return flags;
}

/** يُنظّف مدخلات صلاحيات قادمة من العميل إلى كائن مفاتيح معروفة فقط (للحفظ/العرض قبل الدمج) */
export function sanitizeUnitPermissionInput(input: unknown): Partial<UnitPermissionFlags> {
  const out: Partial<UnitPermissionFlags> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of UNIT_PERMISSION_KEYS) {
    if (typeof (input as Record<string, unknown>)[key] === "boolean") {
      out[key] = Boolean((input as Record<string, unknown>)[key]);
    }
  }
  return out;
}

export function serializeUnitPermissions(flags: UnitPermissionFlags): string {
  return JSON.stringify(flags);
}

export function parseSubCommittees(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** يضمن وجود الوحدات التنظيمية الـ11 في القاعدة (idempotent — يضيف الناقص فقط) */
export async function ensureOrganizationalUnits(): Promise<void> {
  const delegate = (prisma as any)?.organizationalUnit;
  if (!delegate?.findMany || !delegate?.upsert) return;
  const existing: Array<{ id: string }> = await delegate.findMany({ select: { id: true } });
  const have = new Set((existing || []).map((r) => r.id));
  for (const unit of ORG_UNITS_SEED) {
    if (have.has(unit.id)) continue;
    await delegate.upsert({
      where: { id: unit.id },
      update: {},
      create: {
        id: unit.id,
        code: unit.code,
        kind: unit.kind,
        nameAr: unit.nameAr,
        nameNl: unit.nameNl,
        nameEn: unit.nameEn,
        descriptionAr: unit.descriptionAr,
        subCommittees: JSON.stringify(unit.subCommittees),
        subTabs: JSON.stringify(unit.subTabs),
        icon: unit.icon,
        displayOrder: unit.displayOrder,
        departmentId: unit.departmentId,
        isActive: true,
      },
    });
  }
}

export type UnitAccessEntry = {
  assignmentId: string;
  unitId: string;
  unitCode: string;
  unitNameAr: string;
  unitKind: string;
  position: string;
  title: string | null;
  permissions: UnitPermissionFlags;
  isHead: boolean;
};

export type UnitAccess = {
  entries: UnitAccessEntry[];
  assignmentIds: string[];
  unitIds: string[];
  headUnitIds: string[];
  /** اتحاد صلاحيات كل التعيينات النشطة */
  flags: UnitPermissionFlags;
  /** عضو في لجنة الرقابة الداخلية ⇒ قراءة وتدقيق فقط عبر كل المكاتب */
  auditReadOnly: boolean;
};

export function emptyUnitAccess(): UnitAccess {
  return {
    entries: [],
    assignmentIds: [],
    unitIds: [],
    headUnitIds: [],
    flags: { ...EMPTY_UNIT_PERMISSION_FLAGS },
    auditReadOnly: false,
  };
}

/**
 * يقرأ تعيينات المستخدم النشطة (مباشرة عبر userId أو عبر عضويته المرتبطة Member.userId)
 * ويحسب صلاحيات الوحدات. آمن مع قواعد/اختبارات لا تحتوي جدول unit_assignments.
 */
export async function getUserUnitAccess(userId?: string | null): Promise<UnitAccess> {
  const empty = emptyUnitAccess();
  if (!userId) return empty;
  const delegate = (prisma as any)?.unitAssignment;
  if (!delegate?.findMany) return empty;

  let rows: any[] = [];
  try {
    rows = await delegate.findMany({
      where: { status: "active", OR: [{ userId }, { member: { userId } }] },
      include: { unit: { select: { id: true, code: true, kind: true, nameAr: true, isActive: true } } },
    });
  } catch {
    return empty;
  }

  const headLabel = UNIT_POSITIONS.find((p) => p.key === "head")?.labelAr;
  const entries: UnitAccessEntry[] = [];
  for (const row of rows || []) {
    const unit = row.unit;
    if (!unit || unit.isActive === false) continue;
    const permissions = computeUnitPermissionFlags({
      unitCode: unit.code,
      position: row.position,
      raw: parseUnitPermissions(row.permissions),
    });
    entries.push({
      assignmentId: row.id,
      unitId: row.unitId,
      unitCode: unit.code,
      unitNameAr: unit.nameAr,
      unitKind: unit.kind,
      position: row.position,
      title: row.title ?? null,
      permissions,
      isHead: row.position === headLabel,
    });
  }

  const flags: UnitPermissionFlags = { ...EMPTY_UNIT_PERMISSION_FLAGS };
  for (const entry of entries) {
    for (const key of UNIT_PERMISSION_KEYS) {
      if (entry.permissions[key]) flags[key] = true;
    }
  }

  return {
    entries,
    assignmentIds: Array.from(new Set(entries.map((e) => e.assignmentId))),
    unitIds: Array.from(new Set(entries.map((e) => e.unitId))),
    headUnitIds: Array.from(new Set(entries.filter((e) => e.isHead).map((e) => e.unitId))),
    flags,
    auditReadOnly: entries.some((e) => e.unitCode === AUDIT_UNIT_CODE),
  };
}

/** مدير الهيكل التنظيمي: المطور/المالك، القيادة (مستوى ≤ 1)، أو من يملك صلاحية إدارة الأعضاء */
export function isOrganizationManager(ctx: {
  isSystemOwner: boolean;
  roleLevel: number;
  flags?: { canManageDepartmentMembers?: boolean } | null;
}): boolean {
  return Boolean(ctx.isSystemOwner || ctx.roleLevel <= 1 || ctx.flags?.canManageDepartmentMembers);
}

/** يستطيع إدارة تعيينات وحدة معيّنة (مدير عام أو رئيس/مدير الوحدة بصلاحية canManageUnitMembers) */
export function canManageUnit(
  ctx: { isSystemOwner: boolean; roleLevel: number; flags?: { canManageDepartmentMembers?: boolean } | null },
  access: UnitAccess,
  unitId: string | null | undefined
): boolean {
  if (isOrganizationManager(ctx)) return true;
  if (!unitId) return false;
  return access.entries.some((e) => e.unitId === unitId && e.permissions.canManageUnitMembers);
}

/** يستطيع إنشاء خطط عمل: صلاحية الحساب العامة أو صلاحية الوحدة المطلوبة */
export function canCreateWorkPlansForUnit(
  ctx: { isSystemOwner: boolean; roleLevel: number; flags?: { canCreateWorkPlans?: boolean } | null },
  access: UnitAccess,
  unitId: string | null | undefined
): boolean {
  if (ctx.isSystemOwner || ctx.roleLevel <= 1 || ctx.flags?.canCreateWorkPlans) return true;
  if (!unitId) return false;
  return access.entries.some((e) => e.unitId === unitId && e.permissions.canCreateWorkPlans);
}

/** يستطيع إسناد/إدارة المهام: صلاحية الحساب العامة أو صلاحية الوحدة المطلوبة */
export function canAssignTasksForUnit(
  ctx: { isSystemOwner: boolean; roleLevel: number; flags?: { canAssignTasks?: boolean } | null },
  access: UnitAccess,
  unitId: string | null | undefined
): boolean {
  if (ctx.isSystemOwner || ctx.roleLevel <= 1 || ctx.flags?.canAssignTasks) return true;
  if (!unitId) return false;
  return access.entries.some((e) => e.unitId === unitId && e.permissions.canAssignTasks);
}

/** قراءة السجلات المالية: القيادة، أو لجنة الرقابة الداخلية (للقراءة فقط)، أو صلاحية canReadFinance */
export function canReadFinancialLogs(
  ctx: { isSystemOwner: boolean; roleLevel: number },
  access: UnitAccess
): boolean {
  return Boolean(ctx.isSystemOwner || ctx.roleLevel <= 1 || access.auditReadOnly || access.flags.canReadFinance);
}

/** قراءة تقارير المكاتب/سجلات التدقيق: أصحاب canViewReports (حساب أو وحدة) أو لجنة الرقابة الداخلية (للقراءة فقط) */
export function canReadOfficeReports(
  ctx: { isSystemOwner?: boolean; roleLevel?: number; flags?: { canViewReports?: boolean } | null },
  access: UnitAccess
): boolean {
  return Boolean(
    ctx.isSystemOwner ||
    (typeof ctx.roleLevel === "number" && ctx.roleLevel <= 1) ||
    ctx.flags?.canViewReports ||
    access.auditReadOnly ||
    access.flags.canViewReports
  );
}

/**
 * قيد القراءة والتدقيق فقط: عضو لجنة الرقابة الداخلية الذي لا يملك أي صلاحية تنفيذية مستقلة
 * (لا إدارة هيكل، ولا إنشاء خطط، ولا إسناد مهام، ولا صلاحيات حساب عليا) تُرفض كل عملياته الكتابية.
 * أما من يجمع بين عضوية اللجنة ومنصب تنفيذي مستقل فيمارس صلاحيات منصبه الآخر كالمعتاد.
 */
export function isAuditReadOnly(
  ctx: {
    isSystemOwner: boolean;
    roleLevel: number;
    flags?: { canManageDepartmentMembers?: boolean; canAssignTasks?: boolean; canCreateWorkPlans?: boolean } | null;
  },
  access: UnitAccess
): boolean {
  if (!access.auditReadOnly) return false;
  if (ctx.isSystemOwner || ctx.roleLevel <= 1) return false;
  if (ctx.flags?.canManageDepartmentMembers || ctx.flags?.canAssignTasks || ctx.flags?.canCreateWorkPlans) {
    return false;
  }
  if (access.entries.some((e) => e.unitCode !== AUDIT_UNIT_CODE && (e.permissions.canManageUnitMembers || e.permissions.canCreateWorkPlans || e.permissions.canAssignTasks))) {
    return false;
  }
  return true;
}
