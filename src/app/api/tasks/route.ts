import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { requireAuthorize } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { normalizeTaskStatus, TASK_STATUSES } from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  canAssignTasksForUnit,
  getUserUnitAccess,
  isAuditReadOnly,
  isOrganizationManager,
} from "@/lib/org-structure";

const TASK_INCLUDE = {
  plan: { select: { id: true, title: true, departmentId: true, unitId: true } },
  assignee: { select: { id: true, name: true, email: true } },
  assigner: { select: { id: true, name: true } },
  unit: { select: { id: true, code: true, kind: true, nameAr: true, icon: true } },
  assignment: { select: { id: true, targetType: true, targetId: true, position: true, title: true } },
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

export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const planId = searchParams.get("planId");
  const unitId = searchParams.get("unitId");
  const assignmentId = searchParams.get("assignmentId");

  const access = await getUserUnitAccess(ctx.id);
  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;

  const where: any = {};
  const andClauses: any[] = [];
  if (planId) where.planId = planId;
  if (unitId) where.unitId = unitId;
  if (assignmentId) where.assignmentId = assignmentId;

  if (!isTop) {
    if (access.auditReadOnly) {
      // لجنة الرقابة الداخلية: اطلاع وتدقيق (قراءة فقط) على سير عمل كافة المكاتب
    } else if (isOrganizationManager(ctx)) {
      // مدير الهيكل: كل المهام
    } else {
      andClauses.push({
        OR: [
          { assignedTo: ctx.id },
          { createdBy: ctx.id },
          ...(access.assignmentIds.length > 0 ? [{ assignmentId: { in: access.assignmentIds } }] : []),
          ...(access.unitIds.length > 0 ? [{ unitId: { in: access.unitIds } }, { plan: { unitId: { in: access.unitIds } } }] : []),
          ...(ctx.departmentId && ctx.flags.canAssignTasks
            ? [{ plan: { departmentId: ctx.departmentId } }]
            : []),
        ],
      });
    }
  }
  if (andClauses.length > 0) where.AND = andClauses;

  const tasks = await prisma.task.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: TASK_INCLUDE,
  });

  return NextResponse.json(tasks);
}

async function notifyAssigned(
  assignedTo: string,
  taskTitle: string,
  t: (key: string, vars?: Record<string, string>) => string
) {
  await prisma.notification.create({
    data: {
      userId: assignedTo,
      title: t("notification.newTask"),
      message: t("notification.newTaskMessage", { title: taskTitle }),
      link: `/dashboard/v2/tasks`,
    },
  });
}

export async function POST(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });

  const planId = typeof body?.planId === "string" && body.planId.trim() ? body.planId.trim() : null;
  let plan: { departmentId: string; unitId?: string | null } | null = null;
  if (planId) {
    plan = await prisma.workPlan.findUnique({ where: { id: planId }, select: { departmentId: true, unitId: true } });
    if (!plan) return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
  }

  const requestedUnitId = typeof body?.unitId === "string" && body.unitId.trim() ? body.unitId.trim() : "";
  const requestedAssignmentId =
    typeof body?.assignmentId === "string" && body.assignmentId.trim() ? body.assignmentId.trim() : "";
  const assignment = await findAssignment(requestedAssignmentId || null);

  let unitId: string | null = requestedUnitId || plan?.unitId || null;
  if (assignment && !unitId) unitId = assignment.unitId;

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const baseAllowed =
    Boolean(ctx.flags.canAssignTasks) || (await requireAuthorize(sessionUser?.id, "tasks.create"));
  const unitAllowed = canAssignTasksForUnit(ctx, access, unitId);
  if (!baseAllowed && !unitAllowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (unitId) {
    const unit = await findUnit(unitId);
    if (!unit) {
      if (requestedUnitId) return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
      unitId = null;
    }
  }

  if (plan && !(isTop || unitAllowed || isOrganizationManager(ctx)) && plan.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden for another department" }, { status: 403 });
  }

  const dueDate = body?.dueDate ? new Date(body.dueDate) : null;
  let assignedTo =
    typeof body?.assignedTo === "string" && body.assignedTo.trim() ? body.assignedTo.trim() : null;
  if (!assignedTo && assignment?.userId) assignedTo = assignment.userId;
  const status = body?.status ? normalizeTaskStatus(body.status) : "todo";

  const task = await prisma.task.create({
    data: {
      title,
      description: typeof body?.description === "string" ? body.description.trim() || null : null,
      priority: body?.priority || "medium",
      status,
      planId,
      unitId,
      assignmentId: assignment?.id || null,
      dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
      createdBy: ctx.id,
      assignedTo,
    },
    include: TASK_INCLUDE,
  });

  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  const t = (key: string, vars?: Record<string, string>) => getApiMessage(locale, key, vars);
  if (assignedTo) {
    await notifyAssigned(assignedTo, title, t);
  }

  await recordAuditLog({
    userId: ctx.id,
    action: "task.create",
    targetTable: "Task",
    targetId: task.id,
    details: { title: task.title, planId, unitId, assignmentId: assignment?.id || null, assignedTo },
    req,
  });

  return NextResponse.json(task);
}

export async function PATCH(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Task id is required" }, { status: 400 });

  const existing = await prisma.task.findUnique({
    where: { id },
    include: { plan: { select: { departmentId: true, unitId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const taskUnitId = (existing as any).unitId ?? (existing as any).plan?.unitId ?? null;
  const isAssignee =
    existing.assignedTo === ctx.id ||
    Boolean((existing as any).assignmentId && access.assignmentIds.includes((existing as any).assignmentId));
  const inSameDept = !existing.plan?.departmentId || existing.plan.departmentId === ctx.departmentId;
  const baseManage =
    Boolean(ctx.flags.canAssignTasks) || (await requireAuthorize(sessionUser?.id, "tasks.edit"));
  const canManage =
    (baseManage && (isTop || inSameDept)) || canAssignTasksForUnit(ctx, access, taskUnitId);

  if (!canManage && !isAssignee) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (body?.status !== undefined) {
    const nextStatus = normalizeTaskStatus(body.status);
    if (!TASK_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    // المتطوع المُسند إليه يحدّث التقدّم حتى "review"، بينما "done" لاعتماد المدير.
    if (!canManage && nextStatus === "done") {
      return NextResponse.json({ error: "Only task managers can mark done" }, { status: 403 });
    }
    data.status = nextStatus;
  }

  let notifyUserId: string | null = null;
  if (canManage) {
    if (body?.title !== undefined) data.title = String(body.title).trim();
    if (body?.description !== undefined) data.description = body.description ? String(body.description).trim() : null;
    if (body?.priority !== undefined) data.priority = body.priority;
    if (body?.assignedTo !== undefined) data.assignedTo = body.assignedTo || null;
    if (body?.planId !== undefined) data.planId = body.planId || null;
    if (body?.unitId !== undefined) {
      const nextUnitId = body.unitId ? String(body.unitId).trim() : null;
      if (nextUnitId) {
        const unit = await findUnit(nextUnitId);
        if (!unit) return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
      }
      data.unitId = nextUnitId;
    }
    if (body?.assignmentId !== undefined) {
      const nextAssignmentId = body.assignmentId ? String(body.assignmentId).trim() : null;
      const assignment = await findAssignment(nextAssignmentId);
      if (nextAssignmentId && !assignment) {
        return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
      }
      data.assignmentId = assignment?.id || null;
      if (assignment) {
        if (!data.unitId && body?.unitId === undefined) data.unitId = assignment.unitId;
        if (body?.assignedTo === undefined) {
          data.assignedTo = assignment.userId || null;
          notifyUserId = assignment.userId || null;
        }
      }
    }
    if (body?.dueDate !== undefined) {
      const d = body.dueDate ? new Date(body.dueDate) : null;
      data.dueDate = d && !isNaN(d.getTime()) ? d : null;
    }
    if (body?.assignedTo !== undefined && body.assignedTo && body.assignedTo !== existing.assignedTo) {
      notifyUserId = body.assignedTo;
    }
  }

  const task = await prisma.task.update({
    where: { id },
    data,
    include: TASK_INCLUDE,
  });

  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  const t = (key: string, vars?: Record<string, string>) => getApiMessage(locale, key, vars);
  if (canManage && notifyUserId) {
    await notifyAssigned(notifyUserId, task.title, t);
  }

  await recordAuditLog({
    userId: ctx.id,
    action: "task.update",
    targetTable: "Task",
    targetId: task.id,
    details: data,
    req,
  });

  return NextResponse.json(task);
}

export async function DELETE(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  if (isAuditReadOnly(ctx, access)) {
    return NextResponse.json({ error: "Internal audit committee access is read-only" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  const existing = await prisma.task.findUnique({
    where: { id },
    include: { plan: { select: { departmentId: true, unitId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const taskUnitId = (existing as any).unitId ?? (existing as any).plan?.unitId ?? null;
  const baseDelete =
    Boolean(ctx.flags.canAssignTasks) || (await requireAuthorize(sessionUser?.id, "tasks.delete"));
  const allowed =
    (baseDelete && (isTop || !existing.plan?.departmentId || existing.plan.departmentId === ctx.departmentId)) ||
    canAssignTasksForUnit(ctx, access, taskUnitId);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.task.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "task.delete",
    targetTable: "Task",
    targetId: id,
    details: { title: existing.title, unitId: taskUnitId },
    req,
  });
  return NextResponse.json({ success: true });
}
