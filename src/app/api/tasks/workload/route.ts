import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { AUDIT_UNIT_CODE, getUserUnitAccess, isOrganizationManager } from "@/lib/org-structure";
import { addTaskToLoad, emptyLoadCounts, isDoneStatus, pickLeastLoaded, type LoadCounts } from "@/lib/work-scheduling";

/**
 * GET /api/tasks/workload?unitId=
 * توزيع المسؤوليات والأحمال: لكل وحدة تنظيمية عدد المهام المفتوحة والمتأخرة وغير المسندة،
 * ولكل معيّن نشط في الوحدة حمله الحالي، مع اقتراح «الأخف حملاً» لإسناد المهام الجديدة إليه.
 *
 * النطاق: القيادة/المديرون/قرّاء التقارير/الرقابة الداخلية يرون كل الوحدات،
 * وغيرهم يرى فقط الوحدات التي ينتمي إليها.
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  const fullView =
    ctx.isSystemOwner ||
    ctx.roleLevel <= 1 ||
    isOrganizationManager(ctx) ||
    Boolean(ctx.flags?.canViewReports) ||
    access.auditReadOnly;
  if (!fullView && access.entries.length === 0) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const unitFilter = searchParams.get("unitId")?.trim() || "";
  const now = new Date();

  if (unitFilter && !fullView && !access.unitIds.includes(unitFilter)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const unitWhere: Record<string, unknown> = { isActive: true };
  if (unitFilter) unitWhere.id = unitFilter;
  else if (!fullView) unitWhere.id = { in: access.unitIds };

  const units: any[] = await prisma.organizationalUnit.findMany({
    where: unitWhere,
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
  });
  const scopedUnitIds = units.map((u) => u.id);

  if (scopedUnitIds.length === 0) {
    return NextResponse.json({
      generatedAt: now.toISOString(),
      units: [],
      totals: { open: 0, overdue: 0, unassigned: 0 },
    });
  }

  const assignments: any[] = await prisma.unitAssignment.findMany({
    where: { status: "active", unitId: { in: scopedUnitIds } },
    orderBy: [{ createdAt: "asc" }],
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  // أسماء أصحاب التعيينات من الأعضاء/المتطوعين (ليست لهم حسابات بالضرورة)
  const memberIds = Array.from(
    new Set(assignments.filter((a) => a.targetType === "member").map((a) => a.targetId))
  );
  const volunteerIds = Array.from(
    new Set(assignments.filter((a) => a.targetType === "volunteer").map((a) => a.targetId))
  );
  const memberNames = new Map<string, string>();
  const volunteerNames = new Map<string, string>();
  if (memberIds.length > 0) {
    const members = await prisma.member
      .findMany({ where: { id: { in: memberIds } }, select: { id: true, nameAr: true, nameNl: true } })
      .catch(() => [] as any[]);
    for (const m of members as any[]) memberNames.set(m.id, m.nameAr || m.nameNl || m.id);
  }
  if (volunteerIds.length > 0) {
    const volunteers = await prisma.volunteer
      .findMany({ where: { id: { in: volunteerIds } }, select: { id: true, name: true, email: true } })
      .catch(() => [] as any[]);
    for (const v of volunteers as any[]) volunteerNames.set(v.id, v.name || v.email || v.id);
  }

  const assignmentIds = assignments.map((a) => a.id);
  const tasks: any[] = await prisma.task.findMany({
    where: {
      OR: [
        { unitId: { in: scopedUnitIds } },
        { plan: { unitId: { in: scopedUnitIds } } },
        ...(assignmentIds.length > 0 ? [{ assignmentId: { in: assignmentIds } }] : []),
      ],
    },
    select: {
      id: true,
      status: true,
      dueDate: true,
      assignedTo: true,
      assignmentId: true,
      unitId: true,
      updatedAt: true,
      plan: { select: { unitId: true } },
    },
  });

  const assignmentUnit = new Map<string, string>(assignments.map((a) => [a.id, a.unitId]));
  const unitLoad = new Map<string, LoadCounts>();
  const assignmentLoad = new Map<string, LoadCounts>();
  const unassignedByUnit = new Map<string, number>();
  for (const id of scopedUnitIds) unitLoad.set(id, emptyLoadCounts());
  for (const a of assignments) assignmentLoad.set(a.id, emptyLoadCounts());

  for (const task of tasks as any[]) {
    // الأولوية لربط المهمة بتعيين تنظيمي ضمن النطاق، ثم بالوحدة المباشرة، ثم بوحدة الخطة
    const assignmentId = task.assignmentId && assignmentUnit.has(task.assignmentId) ? task.assignmentId : null;
    let effectiveUnit: string | null = null;
    if (assignmentId) effectiveUnit = assignmentUnit.get(assignmentId) || null;
    else if (task.unitId && unitLoad.has(task.unitId)) effectiveUnit = task.unitId;
    else if (task.plan?.unitId && unitLoad.has(task.plan.unitId)) effectiveUnit = task.plan.unitId;
    if (!effectiveUnit) continue;

    addTaskToLoad(unitLoad.get(effectiveUnit)!, task, now);
    if (assignmentId) {
      addTaskToLoad(assignmentLoad.get(assignmentId)!, task, now);
    } else if (!isDoneStatus(task.status) && !task.assignedTo) {
      unassignedByUnit.set(effectiveUnit, (unassignedByUnit.get(effectiveUnit) || 0) + 1);
    }
  }

  function nameFor(a: any): string {
    if (a.targetType === "member") return memberNames.get(a.targetId) || a.title || a.position;
    if (a.targetType === "volunteer") return volunteerNames.get(a.targetId) || a.title || a.position;
    return a.user?.name || a.user?.email || a.title || a.position;
  }

  const payloadUnits = units.map((unit) => {
    const unitAssignments = assignments.filter((a) => a.unitId === unit.id);
    const members = unitAssignments.map((a) => ({
      assignmentId: a.id,
      targetType: a.targetType,
      targetId: a.targetId,
      name: nameFor(a),
      position: a.position,
      title: a.title ?? null,
      linkedUserId: a.userId ?? a.user?.id ?? null,
      load: assignmentLoad.get(a.id) || emptyLoadCounts(),
    }));
    // لجنة الرقابة الداخلية للقراءة والتدقيق فقط — لا تُقترح لإسناد مهام تنفيذية
    const least = unit.code === AUDIT_UNIT_CODE ? null : pickLeastLoaded(members);
    const counts = unitLoad.get(unit.id) || emptyLoadCounts();
    return {
      unitId: unit.id,
      code: unit.code,
      kind: unit.kind,
      nameAr: unit.nameAr,
      nameNl: unit.nameNl ?? null,
      nameEn: unit.nameEn ?? null,
      counts: {
        open: counts.open,
        overdue: counts.overdue,
        unassigned: unassignedByUnit.get(unit.id) || 0,
      },
      recommendedAssignmentId: least?.assignmentId || null,
      members: members.map((m) => ({
        ...m,
        recommended: Boolean(least && m.assignmentId === least.assignmentId),
      })),
    };
  });

  const totals = payloadUnits.reduce(
    (acc, u) => {
      acc.open += u.counts.open;
      acc.overdue += u.counts.overdue;
      acc.unassigned += u.counts.unassigned;
      return acc;
    },
    { open: 0, overdue: 0, unassigned: 0 }
  );

  return NextResponse.json({
    generatedAt: now.toISOString(),
    units: payloadUnits,
    totals,
  });
}
