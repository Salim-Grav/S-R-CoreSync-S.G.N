import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import {
  AUDIT_UNIT_CODE,
  ORG_UNIT_KIND_EXECUTIVE,
  ORG_UNIT_KIND_GOVERNING,
  UNIT_PERMISSION_KEYS,
  UNIT_PERMISSION_LABELS,
  UNIT_POSITIONS,
  canReadOfficeReports,
  ensureOrganizationalUnits,
  getUserUnitAccess,
  parseSubCommittees,
} from "@/lib/org-structure";

/**
 * GET /api/organization/units
 * الهيكل التنظيمي الكامل (3 هيئات + 8 مكاتب) مع عدد المعيّنين النشطين وخطط العمل النشطة والمهام المفتوحة.
 * متاح للقيادة/الإدارة ولمن يملك صلاحية الاطلاع على التقارير أو عضوية وحدة (قراءة فقط).
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (!canReadOfficeReports(ctx, access) && access.entries.length === 0) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await ensureOrganizationalUnits();

  const units = await prisma.organizationalUnit.findMany({
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
  });
  const unitIds = units.map((u) => u.id);

  const [activeAssignments, activePlans, openTasks] = await Promise.all([
    prisma.unitAssignment.findMany({
      where: { status: "active", unitId: { in: unitIds } },
      select: { unitId: true },
    }),
    prisma.workPlan.findMany({
      where: { unitId: { in: unitIds }, status: "active" },
      orderBy: { createdAt: "desc" },
      select: { id: true, unitId: true, title: true, status: true, startDate: true, endDate: true, createdAt: true },
    }),
    prisma.task.findMany({
      where: { unitId: { in: unitIds }, status: { in: ["todo", "in_progress", "review"] } },
      select: { id: true, unitId: true },
    }),
  ]);

  const peopleCount = new Map<string, number>();
  for (const row of activeAssignments) {
    if (!row.unitId) continue;
    peopleCount.set(row.unitId, (peopleCount.get(row.unitId) || 0) + 1);
  }
  const taskCount = new Map<string, number>();
  for (const row of openTasks) {
    if (!row.unitId) continue;
    taskCount.set(row.unitId, (taskCount.get(row.unitId) || 0) + 1);
  }
  const plansByUnit = new Map<string, typeof activePlans>();
  for (const plan of activePlans) {
    if (!plan.unitId) continue;
    const list = plansByUnit.get(plan.unitId) || [];
    list.push(plan);
    plansByUnit.set(plan.unitId, list);
  }

  const payload = units.map((unit) => {
    const plans = plansByUnit.get(unit.id) || [];
    return {
      id: unit.id,
      code: unit.code,
      kind: unit.kind,
      nameAr: unit.nameAr,
      nameNl: unit.nameNl,
      nameEn: unit.nameEn,
      descriptionAr: unit.descriptionAr,
      subCommittees: parseSubCommittees(unit.subCommittees),
      subTabs: parseSubCommittees(unit.subTabs),
      icon: unit.icon,
      displayOrder: unit.displayOrder,
      departmentId: unit.departmentId,
      isActive: unit.isActive,
      counts: {
        people: peopleCount.get(unit.id) || 0,
        activeWorkPlans: plans.length,
        openTasks: taskCount.get(unit.id) || 0,
      },
      activeWorkPlans: plans,
    };
  });

  const summary = {
    totalUnits: units.length,
    governingUnits: units.filter((u) => u.kind === ORG_UNIT_KIND_GOVERNING).length,
    executiveUnits: units.filter((u) => u.kind === ORG_UNIT_KIND_EXECUTIVE).length,
    activeAssignments: activeAssignments.length,
    activeWorkPlans: activePlans.length,
  };

  return NextResponse.json({
    units: payload,
    summary,
    positions: UNIT_POSITIONS,
    permissionKeys: UNIT_PERMISSION_KEYS,
    permissionLabels: UNIT_PERMISSION_LABELS,
    auditUnitCode: AUDIT_UNIT_CODE,
  });
}
