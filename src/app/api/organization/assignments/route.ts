import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { recordAuditLog } from "@/lib/audit";
import {
  AUDIT_UNIT_CODE,
  canAssignTasksForUnit,
  canCreateWorkPlansForUnit,
  canManageUnit,
  computeUnitPermissionFlags,
  getUserUnitAccess,
  isOrganizationManager,
  isValidUnitPosition,
  parseUnitPermissions,
  sanitizeUnitPermissionInput,
  serializeUnitPermissions,
} from "@/lib/org-structure";

const TARGET_TYPES = ["user", "member", "volunteer"] as const;
type TargetType = (typeof TARGET_TYPES)[number];

type TargetMaps = {
  users: Map<string, { id: string; name: string | null; email: string | null; phone: string | null; status: string; subRoleTitle?: string | null }>;
  members: Map<string, { id: string; nameAr: string; nameNl: string; email: string | null; whatsapp: string; status: string; userId: string | null }>;
  volunteers: Map<string, { id: string; name: string; email: string; phone: string | null; status: string; skills: string | null }>;
};

function emptyTargetMaps(): TargetMaps {
  return { users: new Map(), members: new Map(), volunteers: new Map() };
}

async function loadTargetMaps(assignments: Array<{ targetType: string; targetId: string }>): Promise<TargetMaps> {
  const maps = emptyTargetMaps();
  const ids: Record<TargetType, Set<string>> = { user: new Set(), member: new Set(), volunteer: new Set() };
  for (const a of assignments || []) {
    if (a.targetType === "user" || a.targetType === "member" || a.targetType === "volunteer") {
      ids[a.targetType].add(a.targetId);
    }
  }
  try {
    if (ids.user.size > 0) {
      const users = await prisma.user.findMany({
        where: { id: { in: Array.from(ids.user) } },
        select: { id: true, name: true, email: true, phone: true, status: true, subRoleTitle: true },
      });
      for (const u of users) maps.users.set(u.id, u);
    }
  } catch { /* اسم الهدف اختياري للعرض */ }
  try {
    if (ids.member.size > 0) {
      const members = await prisma.member.findMany({
        where: { id: { in: Array.from(ids.member) } },
        select: { id: true, nameAr: true, nameNl: true, email: true, whatsapp: true, status: true, userId: true },
      });
      for (const m of members) maps.members.set(m.id, m);
    }
  } catch { /* ignore */ }
  try {
    if (ids.volunteer.size > 0) {
      const volunteers = await prisma.volunteer.findMany({
        where: { id: { in: Array.from(ids.volunteer) } },
        select: { id: true, name: true, email: true, phone: true, status: true, skills: true },
      });
      for (const v of volunteers) maps.volunteers.set(v.id, v);
    }
  } catch { /* ignore */ }
  return maps;
}

function targetInfo(assignment: { targetType: string; targetId: string }, maps: TargetMaps) {
  if (assignment.targetType === "user") {
    const u = maps.users.get(assignment.targetId);
    return {
      name: u?.name || u?.email || assignment.targetId,
      email: u?.email ?? null,
      phone: u?.phone ?? null,
      status: u?.status ?? null,
      linkedUserId: assignment.targetId,
      subtitle: u?.subRoleTitle ?? null,
    };
  }
  if (assignment.targetType === "member") {
    const m = maps.members.get(assignment.targetId);
    return {
      name: m ? m.nameAr || m.nameNl : assignment.targetId,
      email: m?.email ?? null,
      phone: m?.whatsapp ?? null,
      status: m?.status ?? null,
      linkedUserId: m?.userId ?? null,
      subtitle: null,
    };
  }
  const v = maps.volunteers.get(assignment.targetId);
  return {
    name: v?.name || v?.email || assignment.targetId,
    email: v?.email ?? null,
    phone: v?.phone ?? null,
    status: v?.status ?? null,
    linkedUserId: null,
    subtitle: v?.skills ?? null,
  };
}

function serializeAssignment(assignment: any, maps: TargetMaps) {
  const unitCode = assignment.unit?.code || "";
  const permissions = computeUnitPermissionFlags({
    unitCode,
    position: assignment.position,
    raw: parseUnitPermissions(assignment.permissions),
  });
  return {
    id: assignment.id,
    unitId: assignment.unitId,
    targetType: assignment.targetType,
    targetId: assignment.targetId,
    position: assignment.position,
    title: assignment.title ?? null,
    status: assignment.status,
    notes: assignment.notes ?? null,
    permissions,
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt,
    unit: assignment.unit ?? null,
    target: targetInfo(assignment, maps),
  };
}

const UNIT_SELECT = { select: { id: true, code: true, kind: true, nameAr: true, icon: true, displayOrder: true } } as const;

/**
 * GET /api/organization/assignments?unitId=&status=
 * كل التعيينات التنظيمية (مع أسماء أصحابها وصلاحياتهم الفعلية بعد فرض قيود الرقابة).
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  const allowed =
    isOrganizationManager(ctx) || ctx.flags.canViewReports || access.auditReadOnly || access.entries.length > 0;
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const unitId = searchParams.get("unitId")?.trim();
  const status = searchParams.get("status")?.trim();

  const where: Record<string, unknown> = {};
  if (unitId) where.unitId = unitId;
  if (status && ["active", "inactive"].includes(status)) where.status = status;

  const assignments = await prisma.unitAssignment.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: { unit: UNIT_SELECT },
  });
  const maps = await loadTargetMaps(assignments);

  return NextResponse.json({ assignments: assignments.map((a) => serializeAssignment(a, maps)) });
}

/**
 * POST /api/organization/assignments
 * تعيين مستخدم/عضو أو متقدم/متطوع في وحدة تنظيمية بمنصب وصلاحيات تفصيلية،
 * مع إمكانية توجيه مهمة و/أو خطة عمل إليه مباشرة.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(ctx.role, ctx.roleLevel)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const unitId = typeof body?.unitId === "string" ? body.unitId.trim() : "";
  const targetType = body?.targetType as TargetType;
  const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
  const position = typeof body?.position === "string" ? body.position.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 160) : "";
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : "";

  if (!unitId || !targetId || !TARGET_TYPES.includes(targetType) || !isValidUnitPosition(position)) {
    return NextResponse.json(
      { error: "unitId, targetType, targetId and a valid position are required" },
      { status: 400 }
    );
  }

  const unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
  if (!unit) return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });

  const access = await getUserUnitAccess(ctx.id);
  if (!canManageUnit(ctx, access, unitId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const taskInput = body?.task && typeof body.task === "object" ? body.task : null;
  const taskTitle = typeof taskInput?.title === "string" ? taskInput.title.trim().slice(0, 200) : "";
  const planInput = body?.workPlan && typeof body.workPlan === "object" ? body.workPlan : null;
  const planTitle = typeof planInput?.title === "string" ? planInput.title.trim().slice(0, 200) : "";

  if (planTitle && !canCreateWorkPlansForUnit(ctx, access, unitId)) {
    return NextResponse.json({ error: "Forbidden to create work plans for this unit" }, { status: 403 });
  }
  if (taskTitle && !canAssignTasksForUnit(ctx, access, unitId)) {
    return NextResponse.json({ error: "Forbidden to assign tasks for this unit" }, { status: 403 });
  }

  // لجنة الرقابة الداخلية للقراءة والتدقيق فقط — لا تُوجَّه إليها مهام أو خطط تنفيذية
  if (unit.code === AUDIT_UNIT_CODE && (taskTitle || planTitle)) {
    return NextResponse.json(
      { error: "The internal audit committee is read-only; tasks and work plans cannot be routed to it" },
      { status: 400 }
    );
  }

  // التحقق من وجود الهدف وتحديد مفاتيح الربط
  let userId: string | null = null;
  let memberId: string | null = null;
  let volunteerId: string | null = null;

  if (targetType === "user") {
    const user = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    userId = user.id;
  } else if (targetType === "member") {
    const member = await prisma.member.findUnique({ where: { id: targetId }, select: { id: true, userId: true } });
    if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });
    memberId = member.id;
    userId = member.userId ?? null;
  } else {
    const volunteer = await prisma.volunteer.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!volunteer) return NextResponse.json({ error: "Volunteer not found" }, { status: 404 });
    volunteerId = volunteer.id;
  }

  // منع تكرار التعيين لنفس الحساب المرتبط في الوحدة نفسها
  if (userId) {
    const duplicateByUser = await prisma.unitAssignment.findFirst({ where: { unitId, userId } });
    if (duplicateByUser && !(duplicateByUser.targetType === targetType && duplicateByUser.targetId === targetId)) {
      return NextResponse.json({ error: "This person is already assigned to this unit" }, { status: 409 });
    }
  }

  const flags = computeUnitPermissionFlags({
    unitCode: unit.code,
    position,
    raw: sanitizeUnitPermissionInput(body?.permissions),
  });

  let assignment: any;
  try {
    assignment = await prisma.unitAssignment.create({
      data: {
        unitId,
        targetType,
        targetId,
        userId,
        memberId,
        volunteerId,
        position,
        title: title || null,
        permissions: serializeUnitPermissions(flags),
        status: "active",
        notes: notes || null,
        assignedById: ctx.id,
      },
      include: { unit: UNIT_SELECT },
    });
  } catch (e: any) {
    if (e?.code === "P2002") {
      return NextResponse.json({ error: "This person is already assigned to this unit" }, { status: 409 });
    }
    return NextResponse.json({ error: e?.message || "Failed to create assignment" }, { status: 400 });
  }

  let createdPlan: any = null;
  if (planTitle) {
    try {
      const rawStart = typeof planInput?.startDate === "string" ? planInput.startDate.trim() : "";
      const rawEnd = typeof planInput?.endDate === "string" ? planInput.endDate.trim() : "";
      const startDate = rawStart ? new Date(rawStart) : null;
      const endDate = rawEnd ? new Date(rawEnd) : null;
      createdPlan = await prisma.workPlan.create({
        data: {
          departmentId: unit.departmentId || ctx.departmentId || "dept_board",
          createdById: ctx.id,
          unitId: unit.id,
          title: planTitle,
          description: typeof planInput?.description === "string" && planInput.description.trim() ? planInput.description.trim() : null,
          status: "active",
          startDate: startDate && !isNaN(startDate.getTime()) ? startDate : null,
          endDate: endDate && !isNaN(endDate.getTime()) ? endDate : null,
        },
      });
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || "Failed to create work plan" }, { status: 400 });
    }
  }

  let createdTask: any = null;
  if (taskTitle) {
    try {
      const rawDue = typeof taskInput?.dueDate === "string" ? taskInput.dueDate.trim() : "";
      const dueDate = rawDue ? new Date(rawDue) : null;
      const priority = ["low", "medium", "high"].includes(taskInput?.priority) ? taskInput.priority : "medium";
      createdTask = await prisma.task.create({
        data: {
          title: taskTitle,
          description: typeof taskInput?.description === "string" && taskInput.description.trim() ? taskInput.description.trim() : null,
          priority,
          status: "todo",
          planId: createdPlan?.id || null,
          unitId: unit.id,
          assignmentId: assignment.id,
          assignedTo: userId,
          createdBy: ctx.id,
          dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
        },
      });
      if (userId) {
        const locale = req.cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        await prisma.notification
          .create({
            data: {
              userId,
              title: getApiMessage(locale, "notification.newTask"),
              message: getApiMessage(locale, "notification.newTaskMessage", { title: taskTitle }),
              link: "/dashboard/v2/tasks",
            },
          })
          .catch(() => { });
      }
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || "Failed to create task" }, { status: 400 });
    }
  }

  try {
    await recordAuditLog({
      userId: ctx.id,
      action: "organization.assignment_create",
      targetTable: "UnitAssignment",
      targetId: assignment.id,
      details: {
        unitId,
        unitCode: unit.code,
        targetType,
        targetId,
        position,
        permissions: flags,
        taskId: createdTask?.id || null,
        planId: createdPlan?.id || null,
      },
      req,
    });
  } catch {
    // فشل تسجيل التدقيق لا يجب أن يفشل إنشاء التعيين
  }

  const maps = await loadTargetMaps([assignment]);
  return NextResponse.json(
    {
      assignment: serializeAssignment(assignment, maps),
      task: createdTask,
      plan: createdPlan,
    },
    { status: 201 }
  );
}

/**
 * PATCH /api/organization/assignments
 * تعديل منصب/مسمى/صلاحيات/حالة تعيين قائم (مع إعادة فرض قيود القراءة على لجنة الرقابة).
 */
export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(ctx.role, ctx.roleLevel)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Assignment id is required" }, { status: 400 });

  const existing = await prisma.unitAssignment.findUnique({ where: { id }, include: { unit: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const access = await getUserUnitAccess(ctx.id);
  if (!canManageUnit(ctx, access, existing.unitId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const nextPosition = body?.position !== undefined ? String(body.position).trim() : existing.position;
  if (!isValidUnitPosition(nextPosition)) {
    return NextResponse.json({ error: "Invalid position" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (body?.position !== undefined) data.position = nextPosition;
  if (body?.title !== undefined) data.title = body.title ? String(body.title).trim().slice(0, 160) : null;
  if (body?.notes !== undefined) data.notes = body.notes ? String(body.notes).trim().slice(0, 500) : null;
  if (body?.status !== undefined && ["active", "inactive"].includes(body.status)) data.status = body.status;
  if (body?.permissions !== undefined || body?.position !== undefined) {
    const raw = body?.permissions !== undefined
      ? sanitizeUnitPermissionInput(body.permissions)
      : parseUnitPermissions(existing.permissions);
    data.permissions = serializeUnitPermissions(
      computeUnitPermissionFlags({ unitCode: existing.unit?.code || "", position: nextPosition, raw })
    );
  }

  const updated = await prisma.unitAssignment.update({
    where: { id },
    data,
    include: { unit: UNIT_SELECT },
  });

  try {
    await recordAuditLog({
      userId: ctx.id,
      action: "organization.assignment_update",
      targetTable: "UnitAssignment",
      targetId: id,
      details: data,
      req,
    });
  } catch {
    // فشل تسجيل التدقيق لا يجب أن يفشل تحديث التعيين
  }

  const maps = await loadTargetMaps([updated]);
  return NextResponse.json({ assignment: serializeAssignment(updated, maps) });
}

/** DELETE /api/organization/assignments — إزالة تعيين (المهام المرتبطة تبقى وتُفصل تلقائيًا عبر SetNull) */
export async function DELETE(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(ctx.role, ctx.roleLevel)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const id = (typeof body?.id === "string" && body.id.trim()) || url.searchParams.get("id")?.trim() || "";
  if (!id) return NextResponse.json({ error: "Assignment id is required" }, { status: 400 });

  const existing = await prisma.unitAssignment.findUnique({ where: { id }, include: { unit: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const access = await getUserUnitAccess(ctx.id);
  if (!canManageUnit(ctx, access, existing.unitId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.unitAssignment.delete({ where: { id } });
  try {
    await recordAuditLog({
      userId: ctx.id,
      action: "organization.assignment_delete",
      targetTable: "UnitAssignment",
      targetId: id,
      details: {
        unitId: existing.unitId,
        unitCode: existing.unit?.code || null,
        targetType: existing.targetType,
        targetId: existing.targetId,
        position: existing.position,
      },
      req,
    });
  } catch {
    // فشل تسجيل التدقيق لا يجب أن يفشل حذف التعيين
  }

  return NextResponse.json({ success: true });
}
