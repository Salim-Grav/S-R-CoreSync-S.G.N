import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { requireAuthorize } from "@/lib/auth-helpers";
import { WORK_PLAN_STATUSES } from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";
import {
  canAssignTasksForUnit,
  canCreateWorkPlansForUnit,
  getUserUnitAccess,
  isAuditReadOnly,
  isOrganizationManager,
} from "@/lib/org-structure";
import {
  isTaskPriority,
  isTaskRecurrence,
  parseDateInput,
  validateTaskSchedule,
} from "@/lib/work-scheduling";

const PLAN_INCLUDE = {
  department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  unit: { select: { id: true, code: true, kind: true, nameAr: true, icon: true } },
  tasks: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      startDate: true,
      dueDate: true,
      recurrence: true,
      completedAt: true,
      assignedTo: true,
      unitId: true,
      assignmentId: true,
    },
  },
} as const;

async function findUnit(id: string | null | undefined) {
  if (!id) return null;
  const delegate = (prisma as any)?.organizationalUnit;
  if (!delegate?.findUnique) return null;
  return delegate.findUnique({ where: { id } });
}

async function findAssignment(id: string | null | undefined) {
  if (!id) return null;
  const delegate = (prisma as any)?.unitAssignment;
  if (!delegate?.findUnique) return null;
  return delegate.findUnique({ where: { id } });
}

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const departmentId = searchParams.get("departmentId");
  const unitId = searchParams.get("unitId");
  const status = searchParams.get("status");

  const access = await getUserUnitAccess(ctx.id);
  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;

  const where: any = {};
  if (status && WORK_PLAN_STATUSES.includes(status as any)) where.status = status;

  if (isTop || access.auditReadOnly || isOrganizationManager(ctx)) {
    if (departmentId) where.departmentId = departmentId;
    if (unitId) where.unitId = unitId;
  } else {
    // المستوى ٢ و ٣ يطّلعون على خطط مكتبهم، أو خطط وحداتهم التنظيمية، أو الخطط التي تحتوي مهام مُسندة إليهم
    where.OR = [
      ...(ctx.departmentId ? [{ departmentId: ctx.departmentId }] : []),
      ...(access.unitIds.length > 0 ? [{ unitId: { in: access.unitIds } }] : []),
      { tasks: { some: { assignedTo: ctx.id } } },
      ...(access.assignmentIds.length > 0
        ? [{ tasks: { some: { assignmentId: { in: access.assignmentIds } } } }]
        : []),
    ];
    if (unitId) where.unitId = unitId;
  }

  const plans = await prisma.workPlan.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: PLAN_INCLUDE,
  });

  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : null;
  const requestedUnitId = typeof body?.unitId === "string" ? body.unitId.trim() : "";
  const requestedDept = typeof body?.departmentId === "string" ? body.departmentId.trim() : "";
  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;

  let unit: any = null;
  if (requestedUnitId) {
    unit = await findUnit(requestedUnitId);
    if (!unit) return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
  }

  const baseAllowed =
    Boolean(ctx.flags.canCreateWorkPlans) || (await requireAuthorize(sessionUser?.id, "work_plans.create"));
  const unitAllows = requestedUnitId ? canCreateWorkPlansForUnit(ctx, access, requestedUnitId) : false;
  if (!baseAllowed && !unitAllows) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const departmentId = isTop
    ? requestedDept || unit?.departmentId || ctx.departmentId || ""
    : unitAllows && unit?.departmentId
    ? unit.departmentId
    : ctx.departmentId || "";

  if (!title || !departmentId) {
    return NextResponse.json({ error: "Title and departmentId are required" }, { status: 400 });
  }
  if (!isTop && !unitAllows && requestedDept && requestedDept !== ctx.departmentId) {
    return NextResponse.json({ error: "Cannot create work plan for another department" }, { status: 403 });
  }
  if (!isTop && unit && unit.departmentId && unit.departmentId !== ctx.departmentId && !unitAllows) {
    return NextResponse.json({ error: "Cannot create work plan for another department" }, { status: 403 });
  }

  const status = WORK_PLAN_STATUSES.includes(body?.status) ? body.status : "active";
  const startParsed = parseDateInput(body?.startDate);
  if (!startParsed.valid) return NextResponse.json({ error: "Invalid startDate" }, { status: 400 });
  const endParsed = parseDateInput(body?.endDate);
  if (!endParsed.valid) return NextResponse.json({ error: "Invalid endDate" }, { status: 400 });
  const startDate = startParsed.date;
  const endDate = endParsed.date;
  if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
    return NextResponse.json({ error: "end_before_start" }, { status: 400 });
  }

  const taskTitle = typeof body?.taskTitle === "string" ? body.taskTitle.trim() : "";
  const assignment = await findAssignment(
    typeof body?.assignmentId === "string" && body.assignmentId.trim() ? body.assignmentId.trim() : null
  );
  if (assignment) {
    if (assignment.status && assignment.status !== "active") {
      return NextResponse.json({ error: "Assignment is not active" }, { status: 400 });
    }
    if (unit && assignment.unitId && assignment.unitId !== unit.id) {
      return NextResponse.json({ error: "Assignment does not belong to the selected unit" }, { status: 400 });
    }
  }

  const explicitAssignee =
    typeof body?.assignedTo === "string" && body.assignedTo.trim() ? body.assignedTo.trim() : null;
  if (explicitAssignee) {
    const assignee = await prisma.user.findUnique({ where: { id: explicitAssignee }, select: { id: true, status: true } });
    if (!assignee) return NextResponse.json({ error: "Assignee not found" }, { status: 400 });
    if ((assignee as { status?: string | null }).status === "suspended") {
      return NextResponse.json({ error: "Assignee is suspended" }, { status: 400 });
    }
  }
  let assignedTo = explicitAssignee;
  if (!assignedTo && assignment?.userId) assignedTo = assignment.userId;

  const dueParsed = parseDateInput(body?.dueDate);
  if (!dueParsed.valid) return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
  const dueDate = dueParsed.date;
  const taskStartParsed = parseDateInput(body?.taskStartDate);
  if (!taskStartParsed.valid) return NextResponse.json({ error: "Invalid taskStartDate" }, { status: 400 });
  const taskRecurrenceInput = body?.taskRecurrence === undefined ? "none" : body.taskRecurrence;
  if (!isTaskRecurrence(taskRecurrenceInput)) {
    return NextResponse.json({ error: "Invalid taskRecurrence" }, { status: 400 });
  }
  const taskUntilParsed = parseDateInput(body?.taskRecurrenceUntil);
  if (!taskUntilParsed.valid) return NextResponse.json({ error: "Invalid taskRecurrenceUntil" }, { status: 400 });
  const taskPriority = body?.taskPriority === undefined ? "medium" : body.taskPriority;
  if (!isTaskPriority(taskPriority)) {
    return NextResponse.json({ error: "Invalid taskPriority" }, { status: 400 });
  }

  // إسناد المهمة يتطلب صلاحية إسناد على مستوى الحساب أو على مستوى الوحدة المحددة
  const canAssignQuickTask =
    Boolean(ctx.flags.canAssignTasks) ||
    (await requireAuthorize(sessionUser?.id, "tasks.create")) ||
    canAssignTasksForUnit(ctx, access, unit?.id || null);
  if (taskTitle && !canAssignQuickTask) {
    return NextResponse.json({ error: "Forbidden to assign tasks for this unit" }, { status: 403 });
  }
  if (taskTitle) {
    const taskScheduleError = validateTaskSchedule({
      startDate: taskStartParsed.date,
      dueDate,
      recurrence: taskRecurrenceInput,
      recurrenceUntil: taskUntilParsed.date,
    });
    if (taskScheduleError) return NextResponse.json({ error: taskScheduleError }, { status: 400 });
  }

  const plan = await prisma.workPlan.create({
    data: {
      departmentId,
      createdById: ctx.id,
      unitId: unit?.id || null,
      title,
      description,
      status,
      startDate: startDate && !isNaN(startDate.getTime()) ? startDate : null,
      endDate: endDate && !isNaN(endDate.getTime()) ? endDate : null,
    },
    include: PLAN_INCLUDE,
  });

  let createdTask: { id: string } | null = null;
  if (taskTitle) {
    createdTask = await prisma.task.create({
      data: {
        planId: plan.id,
        unitId: unit?.id || assignment?.unitId || null,
        assignmentId: assignment?.id || null,
        title: taskTitle,
        status: "todo",
        priority: taskPriority,
        createdBy: ctx.id,
        assignedTo,
        startDate: taskStartParsed.date,
        dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
        recurrence: taskRecurrenceInput,
        recurrenceUntil: taskUntilParsed.date,
        reminderLevel: 0,
      },
    });
    if (assignedTo) {
      const locale = req.cookies?.get?.("NEXT_LOCALE")?.value || "ar";
      await prisma.notification.create({
        data: {
          userId: assignedTo,
          title: getApiMessage(locale, "notification.newTask"),
          message: getApiMessage(locale, "notification.newTaskMessage", { title: taskTitle }),
          link: "/dashboard/v2/tasks",
        },
      }).catch(() => {});
    }
  }

  await recordAuditLog({
    userId: ctx.id,
    action: "work_plan.create",
    targetTable: "WorkPlan",
    targetId: plan.id,
    details: { title: plan.title, departmentId, unitId: unit?.id || null, taskId: createdTask?.id || null },
    req,
  });

  return NextResponse.json({ plan, task: createdTask }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "WorkPlan id required" }, { status: 400 });

  const existing = await prisma.workPlan.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const baseAllowed =
    Boolean(ctx.flags.canCreateWorkPlans) || (await requireAuthorize(sessionUser?.id, "work_plans.edit"));
  const sameDept = existing.departmentId === ctx.departmentId;
  const unitAllows = canCreateWorkPlansForUnit(ctx, access, (existing as any).unitId || null);
  const allowed = isTop || isOrganizationManager(ctx) || (baseAllowed && sameDept) || unitAllows;
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body?.title === "string" && body.title.trim()) data.title = body.title.trim();
  if (body?.description !== undefined) data.description = typeof body.description === "string" ? body.description.trim() || null : null;
  if (WORK_PLAN_STATUSES.includes(body?.status)) data.status = body.status;
  if (body?.startDate !== undefined) {
    const parsed = parseDateInput(body.startDate);
    if (!parsed.valid) return NextResponse.json({ error: "Invalid startDate" }, { status: 400 });
    data.startDate = parsed.date;
  }
  if (body?.endDate !== undefined) {
    const parsed = parseDateInput(body.endDate);
    if (!parsed.valid) return NextResponse.json({ error: "Invalid endDate" }, { status: 400 });
    data.endDate = parsed.date;
  }
  const mergedStart =
    body?.startDate !== undefined ? (data.startDate as Date | null) : ((existing as any).startDate ?? null);
  const mergedEnd =
    body?.endDate !== undefined ? (data.endDate as Date | null) : ((existing as any).endDate ?? null);
  if (mergedStart && mergedEnd && mergedEnd.getTime() < mergedStart.getTime()) {
    return NextResponse.json({ error: "end_before_start" }, { status: 400 });
  }
  if (body?.unitId !== undefined) {
    const nextUnitId = body.unitId ? String(body.unitId).trim() : null;
    if (nextUnitId) {
      const unit = await findUnit(nextUnitId);
      if (!unit) return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
      if (!isTop && !isOrganizationManager(ctx) && unit.departmentId && unit.departmentId !== ctx.departmentId && !canCreateWorkPlansForUnit(ctx, access, nextUnitId)) {
        return NextResponse.json({ error: "Cannot move work plan to another department" }, { status: 403 });
      }
    }
    data.unitId = nextUnitId;
  }

  const plan = await prisma.workPlan.update({ where: { id }, data });
  await recordAuditLog({
    userId: ctx.id,
    action: "work_plan.update",
    targetTable: "WorkPlan",
    targetId: plan.id,
    details: data,
    req,
  });

  return NextResponse.json({ plan });
}

export async function DELETE(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "WorkPlan id required" }, { status: 400 });

  const existing = await prisma.workPlan.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const baseAllowed =
    Boolean(ctx.flags.canCreateWorkPlans) || (await requireAuthorize(sessionUser?.id, "work_plans.delete"));
  const sameDept = existing.departmentId === ctx.departmentId;
  const unitAllows = canCreateWorkPlansForUnit(ctx, access, (existing as any).unitId || null);
  const allowed = isTop || isOrganizationManager(ctx) || (baseAllowed && sameDept) || unitAllows;
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.workPlan.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "work_plan.delete",
    targetTable: "WorkPlan",
    targetId: id,
    details: { title: existing.title, unitId: (existing as any).unitId || null },
    req,
  });

  return NextResponse.json({ success: true });
}
