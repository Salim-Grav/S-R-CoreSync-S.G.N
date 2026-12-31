import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/mobile-auth", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("@/lib/server-permissions", () => ({
  getUserAuthContext: vi.fn(),
}));
vi.mock("@/lib/auth-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth-helpers")>();
  return {
    ...actual,
    requireAuthorize: vi.fn(),
  };
});
vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    organizationalUnit: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), create: vi.fn() },
    unitAssignment: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    workPlan: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    task: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    member: { findUnique: vi.fn(), findMany: vi.fn() },
    volunteer: { findUnique: vi.fn(), findMany: vi.fn() },
    notification: { create: vi.fn() },
    auditLog: { findMany: vi.fn(), create: vi.fn() },
    donation: { findMany: vi.fn(), count: vi.fn() },
  },
}));

import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { requireAuthorize } from "@/lib/auth-helpers";
import { recordAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  AUDIT_UNIT_CODE,
  AUDIT_UNIT_ID,
  EMPTY_UNIT_PERMISSION_FLAGS,
  EXECUTIVE_UNITS_SEED,
  GOVERNING_UNITS_SEED,
  ORG_UNITS_SEED,
  UNIT_PERMISSION_KEYS,
  UNIT_PERMISSION_LABELS,
  UNIT_POSITIONS,
  UNIT_POSITION_LABELS,
  canAssignTasksForUnit,
  canCreateWorkPlansForUnit,
  canManageUnit,
  canReadFinancialLogs,
  canReadOfficeReports,
  computeUnitPermissionFlags,
  defaultPermissionsForPosition,
  emptyUnitAccess,
  ensureOrganizationalUnits,
  getUserUnitAccess,
  isAuditReadOnly,
  isOrganizationManager,
  isValidUnitPosition,
  parseSubCommittees,
  parseUnitPermissions,
  sanitizeUnitPermissionInput,
  serializeUnitPermissions,
  type UnitAccess,
} from "../org-structure";
import { GET as rolesGET } from "@/app/api/roles/route";
import { GET as unitsGET } from "@/app/api/organization/units/route";
import {
  GET as assignmentsGET,
  POST as assignmentsPOST,
  PATCH as assignmentsPATCH,
  DELETE as assignmentsDELETE,
} from "@/app/api/organization/assignments/route";
import { GET as candidatesGET } from "@/app/api/organization/candidates/route";
import { GET as tasksGET, POST as tasksPOST, PATCH as tasksPATCH, DELETE as tasksDELETE } from "@/app/api/tasks/route";
import { GET as plansGET, POST as plansPOST, PATCH as plansPATCH, DELETE as plansDELETE } from "@/app/api/work-plans/route";
import { GET as auditLogsGET } from "@/app/api/audit-logs/route";
import { GET as donationsGET } from "@/app/api/donations/route";

const prismaMock = prisma as any;

/** صف تعيين نشط كما يعيده استعلام getUserUnitAccess (مع include.unit.select.isActive) */
function accessRow(unitId: string, code: string, position: string, kind = "executive", permissions: Record<string, boolean> = {}) {
  return {
    id: `as_${unitId}_${position}`,
    unitId,
    position,
    title: null,
    permissions: JSON.stringify(permissions),
    status: "active",
    unit: {
      id: unitId,
      code,
      kind,
      nameAr: code,
      isActive: true,
    },
  };
}

let accessRows: any[] = [];
function setAccess(rows: any[]) {
  accessRows = rows;
}

function ctx(overrides: Record<string, unknown> = {}) {
  return {
    id: "u1",
    name: "Test User",
    email: "u1@test.nl",
    role: "member",
    roleLevel: 3,
    departmentId: null as string | null,
    subRoleTitle: "عضو منتسب",
    status: "active",
    isSystemOwner: false,
    flags: { ...EMPTY_UNIT_PERMISSION_FLAGS, canManageDepartmentMembers: false, canCreateWorkPlans: false, canAssignTasks: false, canWriteContent: false, canApprovePublish: false, canViewReports: false },
    ...overrides,
  };
}

const managerCtx = () =>
  ctx({
    id: "u_admin",
    role: "admin",
    roleLevel: 1,
    isSystemOwner: false,
    flags: {
      canManageDepartmentMembers: true,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canWriteContent: true,
      canApprovePublish: true,
      canViewReports: true,
    },
  });

const sampleUnits = () => [
  { id: "unit_board_chair", code: "board_chair", kind: "governing", nameAr: "رئاسة مجلس الإدارة", nameNl: null, nameEn: null, descriptionAr: "x", subCommittees: "[]", icon: "Crown", displayOrder: 1, departmentId: "dept_board", isActive: true, createdAt: new Date(), updatedAt: new Date() },
  { id: "unit_internal_audit", code: "internal_audit", kind: "governing", nameAr: "لجنة الرقابة الداخلية", nameNl: null, nameEn: null, descriptionAr: "x", subCommittees: "[]", icon: "ShieldCheck", displayOrder: 2, departmentId: "dept_board", isActive: true, createdAt: new Date(), updatedAt: new Date() },
  { id: "unit_media", code: "media", kind: "executive", nameAr: "المكتب الإعلامي", nameNl: null, nameEn: null, descriptionAr: "x", subCommittees: JSON.stringify(["لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي"]), icon: "Megaphone", displayOrder: 7, departmentId: "dept_media", isActive: true, createdAt: new Date(), updatedAt: new Date() },
];

const mediaUnit = {
  id: "unit_media",
  code: "media",
  kind: "executive",
  nameAr: "المكتب الإعلامي",
  nameNl: "Mediabureau",
  nameEn: "Media Office",
  descriptionAr: "x",
  subCommittees: "[]",
  icon: "Megaphone",
  displayOrder: 7,
  departmentId: "dept_media",
  isActive: true,
};

const auditUnit = {
  id: "unit_internal_audit",
  code: "internal_audit",
  kind: "governing",
  nameAr: "لجنة الرقابة الداخلية",
  nameNl: null,
  nameEn: null,
  descriptionAr: "x",
  subCommittees: "[]",
  icon: "ShieldCheck",
  displayOrder: 2,
  departmentId: "dept_board",
  isActive: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const group of Object.values(prismaMock)) {
    for (const fn of Object.values(group as Record<string, unknown>)) {
      (fn as { mockReset?: () => void }).mockReset?.();
    }
  }
  setAccess([]);
  vi.mocked(requireAuthorize).mockResolvedValue(false);
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u1", name: "Test", email: "u1@test.nl", role: "member" } as any);
  vi.mocked(getUserAuthContext).mockResolvedValue(ctx() as any);

  // استعلام صلاحيات الوحدات (include.unit.select.isActive) يعيد صفوف accessRows، وبقية الاستعلامات فارغة افتراضياً
  prismaMock.unitAssignment.findMany.mockImplementation(async (args: any) => {
    if (args?.include?.unit?.select?.isActive) return accessRows;
    return [];
  });
  prismaMock.organizationalUnit.findMany.mockImplementation(async (args: any) => {
    if (args?.select?.id) return ORG_UNITS_SEED.map((u) => ({ id: u.id }));
    return [];
  });
  prismaMock.organizationalUnit.upsert.mockResolvedValue({});
  prismaMock.workPlan.findMany.mockResolvedValue([]);
  prismaMock.task.findMany.mockResolvedValue([]);
  prismaMock.user.findMany.mockResolvedValue([]);
  prismaMock.member.findMany.mockResolvedValue([]);
  prismaMock.auditLog.findMany.mockResolvedValue([]);
  prismaMock.notification.create.mockResolvedValue({});
  prismaMock.volunteer.findMany.mockResolvedValue([
    { id: "v1", name: "متطوع تجريبي", email: "v@test.nl", phone: null, status: "new", skills: null },
  ]);
});

// ═══════════════════ 1) بذرة الهيكل التنظيمي (11 وحدة) ═══════════════════

describe("organizational structure seed (11 units)", () => {
  it("defines exactly 3 governing bodies and 8 executive offices", () => {
    expect(ORG_UNITS_SEED).toHaveLength(11);
    expect(GOVERNING_UNITS_SEED).toHaveLength(3);
    expect(EXECUTIVE_UNITS_SEED).toHaveLength(8);
    expect(GOVERNING_UNITS_SEED.map((u) => u.kind)).toEqual(["governing", "governing", "governing"]);
    expect(EXECUTIVE_UNITS_SEED.every((u) => u.kind === "executive")).toBe(true);
    expect(new Set(ORG_UNITS_SEED.map((u) => u.id)).size).toBe(11);
    expect(new Set(ORG_UNITS_SEED.map((u) => u.code)).size).toBe(11);
    expect(ORG_UNITS_SEED.map((u) => u.displayOrder)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("keeps the exact Arabic names for the governing bodies and executive offices", () => {
    expect(ORG_UNITS_SEED.map((u) => u.nameAr)).toEqual([
      "رئاسة مجلس الإدارة",
      "لجنة الرقابة الداخلية",
      "المجلس الاستشاري",
      "مكتب الأمانة العامة",
      "المكتب المالي",
      "المكتب الإعلامي",
      "مكتب العلاقات العامة",
      "مكتب العلاقات الخارجية",
      "مكتب النشاطات",
      "مكتب رجال الأعمال",
      "المكتب التقني",
    ]);
  });

  it("gives every unit a defined role/description and the oversight committee read & audit mandate", () => {
    for (const unit of ORG_UNITS_SEED) {
      expect(unit.descriptionAr.length).toBeGreaterThan(40);
      expect(unit.departmentId).toBeTruthy();
    }
    const board = ORG_UNITS_SEED.find((u) => u.id === "unit_board_chair")!;
    expect(board.descriptionAr).toContain("الاعتماد النهائي للقرارات والخطط الاستراتيجية");
    expect(board.descriptionAr).toContain("الإشراف الشامل على كافة المكاتب");

    const audit = ORG_UNITS_SEED.find((u) => u.id === AUDIT_UNIT_ID)!;
    expect(audit.code).toBe(AUDIT_UNIT_CODE);
    expect(audit.descriptionAr).toContain("3 أعضاء منتخبين");
    expect(audit.descriptionAr).toContain("Read & Audit");
    expect(audit.descriptionAr).toContain("دون تدخل تنفيذي");

    const advisory = ORG_UNITS_SEED.find((u) => u.id === "unit_advisory_council")!;
    expect(advisory.descriptionAr).toContain("التوصيات القانونية والتنظيمية");
  });

  it("carries the sub-committees of the executive offices", () => {
    const byCode = Object.fromEntries(ORG_UNITS_SEED.map((u) => [u.code, u.subCommittees]));
    expect(byCode.secretariat).toEqual(["أمانة السر", "لجنة التنظيم والتخطيط", "لجنة الشؤون القانونية"]);
    expect(byCode.tech).toEqual([
      "إدارة الموقع الإلكتروني ولوحة التحكم",
      "إدارة قواعد البيانات والإحصائيات",
      "الأمن السيبراني",
      "الدعم الفني للأعضاء",
    ]);
    expect(byCode.finance).toEqual([
      "الصندوق والمحاسبة",
      "إدارة رسوم الانتساب والاشتراكات السنوية",
      "تسجيل التبرعات",
      "تفعيل تجديد العضويات",
    ]);
    expect(byCode.media).toContain("لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي");
    expect(byCode.media).toContain("إدارة معرض الصور الخاص بالفعاليات");
    expect(byCode.media).toContain("تحرير البيانات الصحفية");
    expect(byCode.public_relations.join(" | ")).toContain("VWN");
    expect(byCode.public_relations).toContain("لجنة منظمات المجتمع المدني");
    expect(byCode.external_relations).toEqual(
      expect.arrayContaining(["لجنة الارتباط بالوطن الأم", "لجنة الجاليات", "التواصل مع الجهات الأوروبية والدولية", "التنسيق مع الجاليات السورية في أوروبا"])
    );
    expect(byCode.activities).toEqual(expect.arrayContaining(["لجنة المرأة والمجتمع", "لجنة الشباب والتنمية", "شؤون الطلاب والتعليم", "مبادرات الصحة والدعم النفسي"]));
    expect(byCode.business).toEqual(["لجنة المؤتمرات والمعارض", "لجنة الإغاثة", "دعم رواد الأعمال والمشاريع الاقتصادية", "إدارة المشاريع التنموية"]);
    expect(byCode.board_chair).toEqual([]);
    expect(byCode.internal_audit).toEqual([]);
    expect(byCode.advisory_council).toEqual([]);
  });

  it("defines the five exact Arabic positions and their permission labels", () => {
    expect(UNIT_POSITION_LABELS).toEqual(["رئيس مكتب", "منسق لجنة", "عضو مكتب", "متطوع", "عضو هيئة/لجنة"]);
    expect(UNIT_POSITIONS.map((p) => p.key)).toEqual(["head", "coordinator", "office_member", "volunteer", "committee_member"]);
    expect(isValidUnitPosition("رئيس مكتب")).toBe(true);
    expect(isValidUnitPosition("منسق لجنة")).toBe(true);
    expect(isValidUnitPosition("عضو مكتب")).toBe(true);
    expect(isValidUnitPosition("متطوع")).toBe(true);
    expect(isValidUnitPosition("عضو هيئة/لجنة")).toBe(true);
    expect(isValidUnitPosition("مدير عام")).toBe(false);
    expect(isValidUnitPosition(null)).toBe(false);
    expect(UNIT_PERMISSION_KEYS).toEqual([
      "canManageUnitMembers",
      "canCreateWorkPlans",
      "canAssignTasks",
      "canViewReports",
      "canReadFinance",
      "canAudit",
    ]);
    for (const key of UNIT_PERMISSION_KEYS) {
      expect(typeof UNIT_PERMISSION_LABELS[key]).toBe("string");
      expect(UNIT_PERMISSION_LABELS[key].length).toBeGreaterThan(2);
    }
  });

  it("seeds only missing units (idempotent) via ensureOrganizationalUnits", async () => {
    prismaMock.organizationalUnit.findMany.mockResolvedValueOnce([{ id: "unit_board_chair" }, { id: "unit_media" }]);
    await ensureOrganizationalUnits();
    expect(prismaMock.organizationalUnit.upsert).toHaveBeenCalledTimes(9);
    const createdIds = prismaMock.organizationalUnit.upsert.mock.calls.map((c: any[]) => c[0].where.id);
    expect(createdIds).not.toContain("unit_board_chair");
    expect(createdIds).not.toContain("unit_media");
    expect(createdIds).toContain("unit_internal_audit");
    expect(createdIds).toContain("unit_business");
    const firstCreate = prismaMock.organizationalUnit.upsert.mock.calls[0][0].create;
    expect(firstCreate.subCommittees.startsWith("[")).toBe(true);
    expect(firstCreate.isActive).toBe(true);

    // كل الوحدات موجودة ⇒ لا upsert إطلاقًا
    prismaMock.organizationalUnit.upsert.mockClear();
    prismaMock.organizationalUnit.findMany.mockResolvedValueOnce(ORG_UNITS_SEED.map((u) => ({ id: u.id })));
    await ensureOrganizationalUnits();
    expect(prismaMock.organizationalUnit.upsert).not.toHaveBeenCalled();
  });

  it("parses sub-committees and permissions safely", () => {
    expect(parseSubCommittees('["أ","ب"]')).toEqual(["أ", "ب"]);
    expect(parseSubCommittees("not json")).toEqual([]);
    expect(parseSubCommittees(null)).toEqual([]);
    expect(parseUnitPermissions('{"canAudit":true,"unknown":true,"canViewReports":"yes"}')).toEqual({ canAudit: true });
    expect(parseUnitPermissions("oops")).toEqual({});
    expect(sanitizeUnitPermissionInput({ canAssignTasks: true, hacker: true })).toEqual({ canAssignTasks: true });
    expect(sanitizeUnitPermissionInput(null)).toEqual({});
  });
});

// ═══════════════════ 2) حساب الصلاحيات وقيود الرقابة ═══════════════════

describe("unit permissions computation", () => {
  it("applies position defaults for every position", () => {
    expect(defaultPermissionsForPosition("media", "رئيس مكتب")).toEqual({
      canManageUnitMembers: true,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canViewReports: true,
      canReadFinance: false,
      canAudit: false,
    });
    expect(defaultPermissionsForPosition("media", "منسق لجنة")).toEqual({
      canManageUnitMembers: false,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canViewReports: true,
      canReadFinance: false,
      canAudit: false,
    });
    expect(defaultPermissionsForPosition("media", "عضو مكتب").canViewReports).toBe(true);
    expect(defaultPermissionsForPosition("media", "عضو مكتب").canAssignTasks).toBe(false);
    expect(defaultPermissionsForPosition("media", "عضو هيئة/لجنة").canViewReports).toBe(true);
    expect(defaultPermissionsForPosition("media", "متطوع")).toEqual(EMPTY_UNIT_PERMISSION_FLAGS);
  });

  it("grants finance-office staff read access to financial records only in the finance office", () => {
    expect(defaultPermissionsForPosition("finance", "رئيس مكتب").canReadFinance).toBe(true);
    expect(defaultPermissionsForPosition("finance", "منسق لجنة").canReadFinance).toBe(true);
    expect(defaultPermissionsForPosition("finance", "عضو مكتب").canReadFinance).toBe(true);
    expect(defaultPermissionsForPosition("finance", "متطوع").canReadFinance).toBe(false);
    expect(defaultPermissionsForPosition("media", "رئيس مكتب").canReadFinance).toBe(false);
  });

  it("forces the internal audit committee to read-only: no executive flag can ever survive", () => {
    const flags = computeUnitPermissionFlags({
      unitCode: AUDIT_UNIT_CODE,
      position: "رئيس مكتب",
      raw: { canManageUnitMembers: true, canCreateWorkPlans: true, canAssignTasks: true, canAudit: false },
    });
    expect(flags).toEqual({
      canManageUnitMembers: false,
      canCreateWorkPlans: false,
      canAssignTasks: false,
      canViewReports: true,
      canReadFinance: true,
      canAudit: true,
    });
    expect(parseUnitPermissions(serializeUnitPermissions(flags))).toEqual(flags);
  });

  it("lets explicit raw flags override defaults for regular units", () => {
    const flags = computeUnitPermissionFlags({
      unitCode: "media",
      position: "متطوع",
      raw: { canViewReports: true, canReadFinance: true },
    });
    expect(flags.canViewReports).toBe(true);
    expect(flags.canReadFinance).toBe(true);
    expect(flags.canAssignTasks).toBe(false);
  });
});

// ═══════════════════ 3) صلاحيات المستخدم من تعييناته ═══════════════════

describe("getUserUnitAccess", () => {
  it("returns empty access without a user id or when the table is unavailable", async () => {
    expect(await getUserUnitAccess(undefined)).toEqual(emptyUnitAccess());
    expect(await getUserUnitAccess("u1")).toEqual(emptyUnitAccess());
  });

  it("aggregates active assignments, head units and read-only audit membership", async () => {
    setAccess([
      accessRow("unit_media", "media", "رئيس مكتب"),
      accessRow("unit_finance", "finance", "عضو مكتب"),
      accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing"),
    ]);
    const access = await getUserUnitAccess("u1");
    expect(access.entries).toHaveLength(3);
    expect(access.unitIds).toEqual(["unit_media", "unit_finance", AUDIT_UNIT_ID]);
    expect(access.headUnitIds).toEqual(["unit_media"]);
    expect(access.assignmentIds).toHaveLength(3);
    expect(access.auditReadOnly).toBe(true);
    expect(access.flags.canManageUnitMembers).toBe(true);
    expect(access.flags.canCreateWorkPlans).toBe(true);
    expect(access.flags.canAssignTasks).toBe(true);
    expect(access.flags.canReadFinance).toBe(true);
    expect(access.flags.canAudit).toBe(true);
  });

  it("does not let an audit-row override grant writes", async () => {
    setAccess([
      accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "رئيس مكتب", "governing", {
        canManageUnitMembers: true,
        canCreateWorkPlans: true,
        canAssignTasks: true,
      }),
    ]);
    const access = await getUserUnitAccess("u1");
    expect(access.flags.canManageUnitMembers).toBe(false);
    expect(access.flags.canCreateWorkPlans).toBe(false);
    expect(access.flags.canAssignTasks).toBe(false);
    expect(access.flags.canAudit).toBe(true);
    expect(access.auditReadOnly).toBe(true);
  });

  it("ignores inactive units", async () => {
    setAccess([
      {
        ...accessRow("unit_media", "media", "رئيس مكتب"),
        unit: { id: "unit_media", code: "media", kind: "executive", nameAr: "المكتب الإعلامي", isActive: false },
      },
    ]);
    const access = await getUserUnitAccess("u1");
    expect(access.entries).toHaveLength(0);
    expect(access.unitIds).toEqual([]);
  });

  it("computes access helpers correctly", () => {
    const access: UnitAccess = {
      entries: [
        {
          assignmentId: "a1",
          unitId: "unit_media",
          unitCode: "media",
          unitNameAr: "المكتب الإعلامي",
          unitKind: "executive",
          position: "منسق لجنة",
          title: null,
          permissions: { ...EMPTY_UNIT_PERMISSION_FLAGS, canCreateWorkPlans: true, canAssignTasks: true, canViewReports: true },
          isHead: false,
        },
      ],
      assignmentIds: ["a1"],
      unitIds: ["unit_media"],
      headUnitIds: [],
      flags: { ...EMPTY_UNIT_PERMISSION_FLAGS, canCreateWorkPlans: true, canAssignTasks: true, canViewReports: true },
      auditReadOnly: false,
    };

    const member = ctx();
    expect(isOrganizationManager(member)).toBe(false);
    expect(isOrganizationManager(managerCtx())).toBe(true);
    expect(canManageUnit(member, access, "unit_media")).toBe(false);
    expect(canManageUnit(managerCtx(), access, "unit_media")).toBe(true);
    expect(canCreateWorkPlansForUnit(member, access, "unit_media")).toBe(true);
    expect(canCreateWorkPlansForUnit(member, access, "unit_finance")).toBe(false);
    expect(canAssignTasksForUnit(member, access, "unit_media")).toBe(true);
    expect(canAssignTasksForUnit(member, access, "unit_finance")).toBe(false);
    expect(canReadFinancialLogs(member, access)).toBe(false);
    expect(canReadFinancialLogs(managerCtx(), access)).toBe(true);
    expect(canReadOfficeReports(member, access)).toBe(true);
    expect(isAuditReadOnly(member, access)).toBe(false);
  });

  it("enforces read-only for a pure audit committee member but not for dual-role executives", () => {
    const auditAccess: UnitAccess = {
      entries: [
        {
          assignmentId: "a_audit",
          unitId: AUDIT_UNIT_ID,
          unitCode: AUDIT_UNIT_CODE,
          unitNameAr: "لجنة الرقابة الداخلية",
          unitKind: "governing",
          position: "عضو هيئة/لجنة",
          title: null,
          permissions: { ...EMPTY_UNIT_PERMISSION_FLAGS, canViewReports: true, canReadFinance: true, canAudit: true },
          isHead: false,
        },
      ],
      assignmentIds: ["a_audit"],
      unitIds: [AUDIT_UNIT_ID],
      headUnitIds: [],
      flags: { ...EMPTY_UNIT_PERMISSION_FLAGS, canViewReports: true, canReadFinance: true, canAudit: true },
      auditReadOnly: true,
    };

    const pureMember = ctx();
    expect(canReadFinancialLogs(pureMember, auditAccess)).toBe(true);
    expect(canReadOfficeReports(pureMember, auditAccess)).toBe(true);
    expect(canCreateWorkPlansForUnit(pureMember, auditAccess, "unit_media")).toBe(false);
    expect(canAssignTasksForUnit(pureMember, auditAccess, "unit_media")).toBe(false);
    expect(canManageUnit(pureMember, auditAccess, AUDIT_UNIT_ID)).toBe(false);
    expect(isAuditReadOnly(pureMember, auditAccess)).toBe(true);

    // عضو اللجنة الذي يشغل أيضاً منصباً تنفيذياً مستقلاً (رئيس مكتب إعلامي) لا يُمنع من عمله المكتبي
    const dualRole = ctx({ flags: { ...ctx().flags, canAssignTasks: true } });
    expect(isAuditReadOnly(dualRole, auditAccess)).toBe(false);
    expect(isAuditReadOnly(managerCtx(), auditAccess)).toBe(false);
  });
});

// ═══════════════════ 4) واجهات /api/roles و /api/organization/* ═══════════════════

describe("GET /api/roles", () => {
  it("returns 401 without a session", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(null as any);
    const res = await rolesGET(new NextRequest("http://localhost/api/roles"));
    expect(res.status).toBe(401);
  });

  it("includes the 11 organizational units and positions for a manager", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const res = await rolesGET(new NextRequest("http://localhost/api/roles"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.departments).toHaveLength(7);
    expect(data.organization.units).toHaveLength(11);
    expect(data.organization.positions).toHaveLength(5);
    expect(data.organization.positions.map((p: any) => p.labelAr)).toContain("منسق لجنة");
    expect(data.organization.permissionKeys).toEqual(UNIT_PERMISSION_KEYS);
    expect(data.organization.auditUnitCode).toBe(AUDIT_UNIT_CODE);
  });

  it("returns 401 for a plain member with no unit assignment and no view permission", async () => {
    const res = await rolesGET(new NextRequest("http://localhost/api/roles"));
    expect(res.status).toBe(401);
  });
});

describe("GET /api/organization/units", () => {
  it("returns 401 without a session and 403 for a member outside the structure", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValueOnce(null as any);
    expect((await unitsGET(new NextRequest("http://localhost/api/organization/units"))).status).toBe(401);

    const res = await unitsGET(new NextRequest("http://localhost/api/organization/units"));
    expect(res.status).toBe(403);
  });

  it("returns units with counts of assignees, active plans and open tasks", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findMany.mockImplementation(async (args: any) => {
      if (args?.select?.id) return ORG_UNITS_SEED.map((u) => ({ id: u.id }));
      return sampleUnits();
    });
    prismaMock.unitAssignment.findMany.mockImplementation(async (args: any) => {
      if (args?.include?.unit?.select?.isActive) return accessRows;
      return [{ unitId: "unit_media" }, { unitId: "unit_media" }, { unitId: AUDIT_UNIT_ID }];
    });
    prismaMock.workPlan.findMany.mockResolvedValue([
      { id: "p1", unitId: "unit_media", title: "خطة التغطية الإعلامية", status: "active", startDate: null, endDate: null, createdAt: new Date() },
    ]);
    prismaMock.task.findMany.mockResolvedValue([{ id: "t1", unitId: "unit_media" }]);

    const res = await unitsGET(new NextRequest("http://localhost/api/organization/units"));
    expect(res.status).toBe(200);
    const data = await res.json();
    const media = data.units.find((u: any) => u.id === "unit_media");
    expect(media.counts).toEqual({ people: 2, activeWorkPlans: 1, openTasks: 1 });
    expect(media.activeWorkPlans[0].title).toBe("خطة التغطية الإعلامية");
    expect(media.subCommittees).toEqual(["لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي"]);
    expect(data.units.find((u: any) => u.id === AUDIT_UNIT_ID).counts.people).toBe(1);
    expect(data.summary).toEqual({
      totalUnits: 3,
      governingUnits: 2,
      executiveUnits: 1,
      activeAssignments: 3,
      activeWorkPlans: 1,
    });
    expect(data.positions).toHaveLength(5);
    expect(data.auditUnitCode).toBe("internal_audit");
  });

  it("allows an audit committee member to read the structure in read-only mode", async () => {
    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);
    prismaMock.organizationalUnit.findMany.mockImplementation(async (args: any) => {
      if (args?.select?.id) return ORG_UNITS_SEED.map((u) => ({ id: u.id }));
      return sampleUnits();
    });
    const res = await unitsGET(new NextRequest("http://localhost/api/organization/units"));
    expect(res.status).toBe(200);
  });
});

describe("GET /api/organization/assignments", () => {
  it("lists assignments with effective permissions and target info", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.unitAssignment.findMany.mockImplementation(async (args: any) => {
      if (args?.include?.unit?.select?.isActive) return accessRows;
      return [
        {
          id: "as1",
          unitId: "unit_media",
          targetType: "user",
          targetId: "u2",
          position: "رئيس مكتب",
          title: "مسؤول الإعلام",
          status: "active",
          notes: null,
          permissions: "{}",
          createdAt: new Date(),
          updatedAt: new Date(),
          unit: { id: "unit_media", code: "media", kind: "executive", nameAr: "المكتب الإعلامي", icon: "Megaphone", displayOrder: 7 },
        },
        {
          id: "as2",
          unitId: AUDIT_UNIT_ID,
          targetType: "member",
          targetId: "m1",
          position: "عضو هيئة/لجنة",
          title: null,
          status: "active",
          notes: null,
          permissions: JSON.stringify({ canManageUnitMembers: true }),
          createdAt: new Date(),
          updatedAt: new Date(),
          unit: { id: AUDIT_UNIT_ID, code: AUDIT_UNIT_CODE, kind: "governing", nameAr: "لجنة الرقابة الداخلية", icon: "ShieldCheck", displayOrder: 2 },
        },
      ];
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: "u2", name: "سالم", email: "salem@test.nl", phone: null, status: "active", subRoleTitle: "مدير" }]);
    prismaMock.member.findMany.mockResolvedValue([{ id: "m1", nameAr: "عضو متقدم", nameNl: "lid", email: "mem@test.nl", whatsapp: "0612345678", status: "pending", userId: null }]);

    const res = await assignmentsGET(new NextRequest("http://localhost/api/organization/assignments"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.assignments).toHaveLength(2);
    const mediaAssignment = data.assignments.find((a: any) => a.id === "as1");
    expect(mediaAssignment.target.name).toBe("سالم");
    expect(mediaAssignment.permissions.canManageUnitMembers).toBe(true);
    expect(mediaAssignment.permissions.canCreateWorkPlans).toBe(true);
    const auditAssignment = data.assignments.find((a: any) => a.id === "as2");
    expect(auditAssignment.target.name).toBe("عضو متقدم");
    // حتى مع وجود canManageUnitMembers في الصف المخزّن، القيد يُفرض عند القراءة
    expect(auditAssignment.permissions.canManageUnitMembers).toBe(false);
    expect(auditAssignment.permissions.canAudit).toBe(true);
    expect(auditAssignment.permissions.canReadFinance).toBe(true);
  });

  it("returns 403 for a plain member", async () => {
    const res = await assignmentsGET(new NextRequest("http://localhost/api/organization/assignments"));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/organization/assignments", () => {
  const post = (body: unknown) =>
    assignmentsPOST(
      new NextRequest("http://localhost/api/organization/assignments", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      })
    );

  const createdAssignmentRow = (over: Record<string, unknown> = {}) => ({
    id: "as_new",
    unitId: "unit_media",
    targetType: "volunteer",
    targetId: "v1",
    userId: null,
    memberId: null,
    volunteerId: "v1",
    position: "منسق لجنة",
    title: null,
    status: "active",
    notes: null,
    permissions: "{}",
    createdAt: new Date(),
    updatedAt: new Date(),
    unit: { id: "unit_media", code: "media", kind: "executive", nameAr: "المكتب الإعلامي", icon: "Megaphone", displayOrder: 7 },
    ...over,
  });

  it("returns 401 without a session and 400 for a missing/invalid position", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValueOnce(null as any);
    expect((await post({ unitId: "unit_media", targetType: "volunteer", targetId: "v1", position: "متطوع" })).status).toBe(401);

    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const bad = await post({ unitId: "unit_media", targetType: "volunteer", targetId: "v1", position: "منصب وهمي" });
    expect(bad.status).toBe(400);
    const missing = await post({ unitId: "unit_media", targetType: "volunteer", targetId: "v1" });
    expect(missing.status).toBe(400);
  });

  it("returns 403 for a member who cannot manage the unit and 404 for an unknown unit", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValueOnce(null);
    const notFound = await post({ unitId: "unit_x", targetType: "volunteer", targetId: "v1", position: "متطوع" });
    expect(notFound.status).toBe(404);

    vi.mocked(getUserAuthContext).mockResolvedValue(ctx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValueOnce(mediaUnit);
    const forbidden = await post({ unitId: "unit_media", targetType: "volunteer", targetId: "v1", position: "متطوع" });
    expect(forbidden.status).toBe(403);
  });

  it("assigns a volunteer to an office with position defaults, a work plan and a routed task", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.volunteer.findUnique.mockResolvedValue({ id: "v1" });
    prismaMock.unitAssignment.findFirst.mockResolvedValue(null);
    prismaMock.unitAssignment.create.mockImplementation(async (args: any) => createdAssignmentRow({ permissions: args.data.permissions, title: args.data.title }));
    prismaMock.workPlan.create.mockResolvedValue({ id: "p_new", title: "خطة الحملة الإعلامية", unitId: "unit_media" });
    prismaMock.task.create.mockResolvedValue({ id: "t_new", title: "تصميم بوستر الفعالية" });

    const res = await post({
      unitId: "unit_media",
      targetType: "volunteer",
      targetId: "v1",
      position: "منسق لجنة",
      title: "مسؤول الحملة",
      workPlan: { title: "خطة الحملة الإعلامية", description: "تغطية الفعالية" },
      task: { title: "تصميم بوستر الفعالية", priority: "high", dueDate: "2026-12-20" },
    });

    expect(res.status).toBe(201);
    const createArgs = prismaMock.unitAssignment.create.mock.calls[0][0].data;
    expect(createArgs).toMatchObject({
      unitId: "unit_media",
      targetType: "volunteer",
      targetId: "v1",
      volunteerId: "v1",
      userId: null,
      memberId: null,
      position: "منسق لجنة",
      status: "active",
    });
    const savedPermissions = JSON.parse(createArgs.permissions);
    expect(savedPermissions).toMatchObject({
      canManageUnitMembers: false,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canViewReports: true,
      canReadFinance: false,
      canAudit: false,
    });

    const planArgs = prismaMock.workPlan.create.mock.calls[0][0].data;
    expect(planArgs).toMatchObject({ departmentId: "dept_media", unitId: "unit_media", title: "خطة الحملة الإعلامية", status: "active" });

    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs).toMatchObject({
      title: "تصميم بوستر الفعالية",
      priority: "high",
      status: "todo",
      planId: "p_new",
      unitId: "unit_media",
      assignmentId: "as_new",
      assignedTo: null,
    });

    expect(recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.assignment_create", targetTable: "UnitAssignment", targetId: "as_new" })
    );
  });

  it("links a member-applicant assignment to their user account and routes tasks to that account", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.member.findUnique.mockResolvedValue({ id: "m1", userId: "u_member" });
    prismaMock.unitAssignment.findFirst.mockResolvedValue(null);
    prismaMock.unitAssignment.create.mockImplementation(async (args: any) =>
      createdAssignmentRow({ targetType: "member", targetId: "m1", memberId: "m1", userId: "u_member", permissions: args.data.permissions })
    );
    prismaMock.task.create.mockResolvedValue({ id: "t2", title: "مهمة" });

    const res = await post({
      unitId: "unit_media",
      targetType: "member",
      targetId: "m1",
      position: "عضو مكتب",
      task: { title: "تحرير الخبر" },
    });
    expect(res.status).toBe(201);
    const createArgs = prismaMock.unitAssignment.create.mock.calls[0][0].data;
    expect(createArgs.memberId).toBe("m1");
    expect(createArgs.userId).toBe("u_member");
    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs.assignedTo).toBe("u_member");
    expect(prismaMock.notification.create).toHaveBeenCalled();
  });

  it("rejects duplicate assignment of the same account in the same unit with 409", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.member.findUnique.mockResolvedValue({ id: "m1", userId: "u_member" });
    prismaMock.unitAssignment.findFirst.mockResolvedValue({ id: "old", targetType: "user", targetId: "u_member" });
    const res = await post({ unitId: "unit_media", targetType: "member", targetId: "m1", position: "عضو مكتب" });
    expect(res.status).toBe(409);
  });

  it("forces internal audit committee assignments to read-only and refuses routing tasks/plans to it", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(auditUnit);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u_member3" });
    prismaMock.unitAssignment.findFirst.mockResolvedValue(null);
    prismaMock.unitAssignment.create.mockImplementation(async (args: any) =>
      createdAssignmentRow({
        unitId: AUDIT_UNIT_ID,
        targetType: "user",
        targetId: "u_member3",
        userId: "u_member3",
        position: "عضو هيئة/لجنة",
        permissions: args.data.permissions,
        unit: { id: AUDIT_UNIT_ID, code: AUDIT_UNIT_CODE, kind: "governing", nameAr: "لجنة الرقابة الداخلية", icon: "ShieldCheck", displayOrder: 2 },
      })
    );

    const withTask = await post({
      unitId: AUDIT_UNIT_ID,
      targetType: "user",
      targetId: "u_member3",
      position: "عضو هيئة/لجنة",
      task: { title: "مهمة تدقيق" },
    });
    expect(withTask.status).toBe(400);

    const withPlan = await post({
      unitId: AUDIT_UNIT_ID,
      targetType: "user",
      targetId: "u_member3",
      position: "عضو هيئة/لجنة",
      workPlan: { title: "خطة" },
    });
    expect(withPlan.status).toBe(400);

    const ok = await post({
      unitId: AUDIT_UNIT_ID,
      targetType: "user",
      targetId: "u_member3",
      position: "رئيس مكتب",
      permissions: { canManageUnitMembers: true, canCreateWorkPlans: true, canAssignTasks: true },
    });
    expect(ok.status).toBe(201);
    const saved = JSON.parse(prismaMock.unitAssignment.create.mock.calls[0][0].data.permissions);
    expect(saved).toEqual({
      canManageUnitMembers: false,
      canCreateWorkPlans: false,
      canAssignTasks: false,
      canViewReports: true,
      canReadFinance: true,
      canAudit: true,
    });
  });

  it("lets an office head with unit permission assign people to their own unit only", async () => {
    // رئيس المكتب الإعلامي: مستوى 3 بلا صلاحيات حساب، لكن تعيينه في وحدة media يمنحه canManageUnitMembers
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    setAccess([accessRow("unit_media", "media", "رئيس مكتب")]);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.volunteer.findUnique.mockResolvedValue({ id: "v1" });
    prismaMock.unitAssignment.create.mockImplementation(async (args: any) => createdAssignmentRow({ permissions: args.data.permissions }));

    const res = await post({ unitId: "unit_media", targetType: "volunteer", targetId: "v1", position: "متطوع" });
    expect(res.status).toBe(201);
    expect(prismaMock.unitAssignment.create).toHaveBeenCalledTimes(1);
  });
});

describe("PATCH/DELETE /api/organization/assignments", () => {
  it("updates position/permissions and keeps audit assignments read-only", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.unitAssignment.findUnique.mockResolvedValue({
      id: "as2",
      unitId: AUDIT_UNIT_ID,
      position: "عضو هيئة/لجنة",
      permissions: "{}",
      unit: { id: AUDIT_UNIT_ID, code: AUDIT_UNIT_CODE, kind: "governing", nameAr: "لجنة الرقابة الداخلية", icon: "ShieldCheck", displayOrder: 2 },
    });
    prismaMock.unitAssignment.update.mockImplementation(async (args: any) => ({
      id: "as2",
      unitId: AUDIT_UNIT_ID,
      targetType: "user",
      targetId: "u9",
      position: args.data.position || "عضو هيئة/لجنة",
      title: null,
      status: args.data.status || "active",
      notes: null,
      permissions: args.data.permissions || "{}",
      createdAt: new Date(),
      updatedAt: new Date(),
      unit: { id: AUDIT_UNIT_ID, code: AUDIT_UNIT_CODE, kind: "governing", nameAr: "لجنة الرقابة الداخلية", icon: "ShieldCheck", displayOrder: 2 },
    }));
    prismaMock.user.findMany.mockResolvedValue([{ id: "u9", name: "عضو", email: "a@b.nl", phone: null, status: "active", subRoleTitle: null }]);

    const res = await assignmentsPATCH(
      new NextRequest("http://localhost/api/organization/assignments", {
        method: "PATCH",
        body: JSON.stringify({ id: "as2", position: "منسق لجنة", status: "inactive", permissions: { canAssignTasks: true } }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.assignment.status).toBe("inactive");
    expect(data.assignment.permissions.canAssignTasks).toBe(false);
    expect(data.assignment.permissions.canAudit).toBe(true);
    const updateData = prismaMock.unitAssignment.update.mock.calls[0][0].data;
    const saved = JSON.parse(updateData.permissions);
    expect(saved.canAssignTasks).toBe(false);
    expect(saved.canAudit).toBe(true);
  });

  it("rejects invalid positions and deletions by unauthorized members", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.unitAssignment.findUnique.mockResolvedValue({ id: "as1", unitId: "unit_media", position: "متطوع", permissions: "{}", unit: mediaUnit });
    const bad = await assignmentsPATCH(
      new NextRequest("http://localhost/api/organization/assignments", {
        method: "PATCH",
        body: JSON.stringify({ id: "as1", position: "منصب مجهول" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(bad.status).toBe(400);

    vi.mocked(getUserAuthContext).mockResolvedValue(ctx() as any);
    const forbidden = await assignmentsDELETE(
      new NextRequest("http://localhost/api/organization/assignments?id=as1", { method: "DELETE" })
    );
    expect(forbidden.status).toBe(403);
    expect(prismaMock.unitAssignment.delete).not.toHaveBeenCalled();

    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.unitAssignment.delete.mockResolvedValue({});
    const ok = await assignmentsDELETE(
      new NextRequest("http://localhost/api/organization/assignments?id=as1", { method: "DELETE" })
    );
    expect(ok.status).toBe(200);
    expect(prismaMock.unitAssignment.delete).toHaveBeenCalledWith({ where: { id: "as1" } });
    expect(recordAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: "organization.assignment_delete", targetId: "as1" }));
  });
});

describe("GET /api/organization/candidates", () => {
  it("returns 403 for a plain member and a unified list for a manager", async () => {
    const res403 = await candidatesGET(new NextRequest("http://localhost/api/organization/candidates"));
    expect(res403.status).toBe(403);

    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.user.findMany.mockResolvedValue([{ id: "u2", name: "سالم", email: "s@test.nl", phone: null, status: "active", subRoleTitle: "مدير مكتب" }]);
    prismaMock.member.findMany.mockResolvedValue([{ id: "m1", nameAr: "متقدم", nameNl: "aanvrager", email: "m@test.nl", whatsapp: "06", status: "pending", userId: null }]);
    prismaMock.volunteer.findMany.mockResolvedValue([{ id: "v1", name: "متطوع", email: "v@test.nl", phone: null, status: "new", skills: "تصميم" }]);

    const res = await candidatesGET(new NextRequest("http://localhost/api/organization/candidates?q=test"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.candidates.map((c: any) => `${c.targetType}:${c.targetId}`)).toEqual(
      expect.arrayContaining(["user:u2", "member:m1", "volunteer:v1"])
    );
    expect(data.candidates).toHaveLength(3);
  });
});

// ═══════════════════ 5) توجيه المهام وخطط العمل للوحدات ═══════════════════

describe("tasks routing to organizational units", () => {
  it("blocks any write by a pure internal-audit member (read-only oversight)", async () => {
    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);

    const postRes = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: "مهمة", unitId: "unit_media" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(postRes.status).toBe(403);
    expect((await postRes.json()).error).toContain("read-only");

    prismaMock.task.findUnique.mockResolvedValue({ id: "t1", title: "مهمة", assignedTo: "u_other", assignmentId: null, unitId: "unit_media", plan: null });
    const patchRes = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        body: JSON.stringify({ id: "t1", status: "done" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(patchRes.status).toBe(403);
    const deleteRes = await tasksDELETE(
      new Request("http://localhost/api/tasks", {
        method: "DELETE",
        body: JSON.stringify({ id: "t1" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(deleteRes.status).toBe(403);
    expect(prismaMock.task.update).not.toHaveBeenCalled();
    expect(prismaMock.task.delete).not.toHaveBeenCalled();
  });

  it("lets the audit committee read every task across offices without filters", async () => {
    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);
    const res = await tasksGET(new Request("http://localhost/api/tasks"));
    expect(res.status).toBe(200);
    expect(prismaMock.task.findMany.mock.calls[0][0].where).toEqual({});
  });

  it("lets an office head create and route a task to their unit and assignment", async () => {
    setAccess([accessRow("unit_media", "media", "رئيس مكتب")]);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u_writer", status: "active" });
    prismaMock.task.create.mockResolvedValue({ id: "t_new", title: "تحديث الخبر" });

    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: "تحديث الخبر", unitId: "unit_media", assignedTo: "u_writer" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs).toMatchObject({ title: "تحديث الخبر", unitId: "unit_media", assignedTo: "u_writer", createdBy: "u1", status: "todo" });
    expect(prismaMock.notification.create).toHaveBeenCalled();
    expect(recordAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: "task.create", targetId: "t_new" }));
  });

  it("routes a task to an assignment (member/volunteer without account) and resolves the linked user", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.unitAssignment.findUnique.mockResolvedValue({ id: "as7", unitId: "unit_media", userId: "u_linked" });
    prismaMock.task.create.mockResolvedValue({ id: "t7", title: "مهمة موجّهة" });

    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: "مهمة موجّهة", assignmentId: "as7" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs).toMatchObject({ assignmentId: "as7", unitId: "unit_media", assignedTo: "u_linked" });
  });

  it("denies a plain member without a unit position", async () => {
    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: "مهمة", unitId: "unit_media" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(403);
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });

  it("lets a member update progress on a task routed to their own assignment", async () => {
    setAccess([accessRow("unit_media", "media", "متطوع")]);
    prismaMock.task.findUnique.mockResolvedValue({
      id: "t5",
      title: "مهمة",
      status: "todo",
      assignedTo: null,
      assignmentId: "as_unit_media_متطوع",
      unitId: "unit_media",
      plan: null,
    });
    prismaMock.task.update.mockResolvedValue({ id: "t5", title: "مهمة", status: "in_progress" });

    const res = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        body: JSON.stringify({ id: "t5", status: "in_progress" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    expect(prismaMock.task.update.mock.calls[0][0].data).toEqual({ status: "in_progress" });

    // لا يستطيع إغلاق المهمة بنفسه دون صلاحية إدارة
    const doneRes = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        body: JSON.stringify({ id: "t5", status: "done" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(doneRes.status).toBe(403);
  });

  it("scopes GET /api/tasks to the units and assignments of a regular member", async () => {
    setAccess([accessRow("unit_media", "media", "عضو مكتب")]);
    await tasksGET(new Request("http://localhost/api/tasks"));
    const where = prismaMock.task.findMany.mock.calls[0][0].where;
    expect(where.AND).toHaveLength(1);
    const or = where.AND[0].OR;
    expect(or).toEqual(
      expect.arrayContaining([
        { assignedTo: "u1" },
        { createdBy: "u1" },
        { assignmentId: { in: ["as_unit_media_عضو مكتب"] } },
        { unitId: { in: ["unit_media"] } },
        { plan: { unitId: { in: ["unit_media"] } } },
      ])
    );
  });
});

describe("work plans linked to organizational units", () => {
  it("lets a unit head create a work plan for their own unit", async () => {
    setAccess([accessRow("unit_media", "media", "رئيس مكتب")]);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.workPlan.create.mockResolvedValue({ id: "p_new", title: "خطة الإعلام", unitId: "unit_media", departmentId: "dept_media" });

    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        body: JSON.stringify({ title: "خطة الإعلام", unitId: "unit_media" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(201);
    const planArgs = prismaMock.workPlan.create.mock.calls[0][0].data;
    expect(planArgs).toMatchObject({ unitId: "unit_media", departmentId: "dept_media", createdById: "u1", title: "خطة الإعلام" });
    expect(recordAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: "work_plan.create", targetId: "p_new" }));
  });

  it("denies creating a plan for a unit the member does not lead", async () => {
    setAccess([accessRow("unit_media", "media", "رئيس مكتب")]);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue({ ...mediaUnit, id: "unit_finance", code: "finance", departmentId: "dept_finance" });
    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        body: JSON.stringify({ title: "خطة", unitId: "unit_finance" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(403);
    expect(prismaMock.workPlan.create).not.toHaveBeenCalled();
  });

  it("blocks writes from a pure internal-audit member and lets them read all plans", async () => {
    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);

    const postRes = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        body: JSON.stringify({ title: "خطة", unitId: "unit_media" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(postRes.status).toBe(403);
    expect((await postRes.json()).error).toContain("read-only");

    prismaMock.workPlan.findUnique.mockResolvedValue({ id: "p1", departmentId: "dept_media", title: "خطة", unitId: "unit_media" });
    const patchRes = await plansPATCH(
      new NextRequest("http://localhost/api/work-plans", {
        method: "PATCH",
        body: JSON.stringify({ id: "p1", title: "تعديل" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(patchRes.status).toBe(403);
    const deleteRes = await plansDELETE(
      new NextRequest("http://localhost/api/work-plans", {
        method: "DELETE",
        body: JSON.stringify({ id: "p1" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(deleteRes.status).toBe(403);

    const listRes = await plansGET(new NextRequest("http://localhost/api/work-plans"));
    expect(listRes.status).toBe(200);
    expect(prismaMock.workPlan.findMany.mock.calls[0][0].where).toEqual({});
  });

  it("scopes GET /api/work-plans to the member's units and routed assignments", async () => {
    setAccess([accessRow("unit_media", "media", "عضو مكتب")]);
    await plansGET(new NextRequest("http://localhost/api/work-plans"));
    const where = prismaMock.workPlan.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual(
      expect.arrayContaining([
        { unitId: { in: ["unit_media"] } },
        { tasks: { some: { assignedTo: "u1" } } },
        { tasks: { some: { assignmentId: { in: ["as_unit_media_عضو مكتب"] } } } },
      ])
    );
  });

  it("passes unitId and assignmentId through to routed tasks in POST /api/work-plans", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.unitAssignment.findUnique.mockResolvedValue({ id: "as3", unitId: "unit_media", userId: null });
    prismaMock.workPlan.create.mockResolvedValue({ id: "p3", title: "خطة", unitId: "unit_media" });
    prismaMock.task.create.mockResolvedValue({ id: "t3" });

    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        body: JSON.stringify({ title: "خطة", unitId: "unit_media", taskTitle: "مهمة أولى", assignmentId: "as3" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(201);
    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs).toMatchObject({ planId: "p3", unitId: "unit_media", assignmentId: "as3", title: "مهمة أولى", assignedTo: null });
  });
});

// ═══════════════════ 6) وصول الرقابة الداخلية للقراءة فقط للسجلات والتقارير ═══════════════════

describe("internal audit committee read-only access to logs and financial records", () => {
  it("grants the audit committee full read of audit logs with readOnly=true, while a plain member is blocked", async () => {
    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);
    const res = await auditLogsGET(new NextRequest("http://localhost/api/audit-logs"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.readOnly).toBe(true);
    expect(prismaMock.auditLog.findMany.mock.calls[0][0].where).toEqual({});

    setAccess([]);
    const blocked = await auditLogsGET(new NextRequest("http://localhost/api/audit-logs"));
    expect(blocked.status).toBe(403);
  });

  it("keeps department scoping for a department head who only has canViewReports", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(
      ctx({
        id: "u_head",
        roleLevel: 2,
        departmentId: "dept_media",
        flags: { ...ctx().flags, canViewReports: true },
      }) as any
    );
    const res = await auditLogsGET(new NextRequest("http://localhost/api/audit-logs"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.readOnly).toBe(false);
    expect(prismaMock.auditLog.findMany.mock.calls[0][0].where).toEqual({
      OR: [{ userId: "u_head" }, { user: { departmentId: "dept_media" } }],
    });
  });

  it("allows financial log reads for the audit committee but blocks plain members and non-finance report readers", async () => {
    prismaMock.donation.findMany.mockResolvedValue([]);
    prismaMock.donation.count.mockResolvedValue(0);

    setAccess([accessRow(AUDIT_UNIT_ID, AUDIT_UNIT_CODE, "عضو هيئة/لجنة", "governing")]);
    const ok = await donationsGET(new Request("http://localhost/api/donations"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).readOnly).toBe(true);

    setAccess([]);
    expect((await donationsGET(new Request("http://localhost/api/donations"))).status).toBe(403);

    // عضو مكتب عادي يملك canViewReports فقط لا يرى السجلات المالية
    vi.mocked(getUserAuthContext).mockResolvedValue(ctx({ flags: { ...ctx().flags, canViewReports: true } }) as any);
    expect((await donationsGET(new Request("http://localhost/api/donations"))).status).toBe(403);

    // عضو المكتب المالي يملك canReadFinance ⇒ يقرأ
    setAccess([accessRow("unit_finance", "finance", "عضو مكتب")]);
    expect((await donationsGET(new Request("http://localhost/api/donations"))).status).toBe(200);
  });
});
