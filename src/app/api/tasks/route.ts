import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import { normalizeTaskStatus, TASK_STATUSES } from "@/lib/organization";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const planId = searchParams.get("planId");

  const where: any = {};
  if (planId) where.planId = planId;

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  if (!isTop) {
    where.OR = [
      { assignedTo: ctx.id },
      { createdBy: ctx.id },
      ...(ctx.departmentId && ctx.flags.canAssignTasks
        ? [{ plan: { departmentId: ctx.departmentId } }]
        : []),
    ];
  }

  const tasks = await prisma.task.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      plan: { select: { id: true, title: true, departmentId: true } },
      assignee: { select: { id: true, name: true, email: true } },
      assigner: { select: { id: true, name: true } },
    },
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
  if (!ctx.flags.canAssignTasks) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });

  const planId = typeof body?.planId === "string" && body.planId.trim() ? body.planId.trim() : null;
  if (planId) {
    const plan = await prisma.workPlan.findUnique({ where: { id: planId }, select: { departmentId: true } });
    if (!plan) return NextResponse.json({ error: "Work plan not found" }, { status: 404 });
    if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && plan.departmentId !== ctx.departmentId) {
      return NextResponse.json({ error: "Forbidden for another department" }, { status: 403 });
    }
  }

  const dueDate = body?.dueDate ? new Date(body.dueDate) : null;
  const assignedTo = typeof body?.assignedTo === "string" && body.assignedTo.trim() ? body.assignedTo.trim() : null;
  const status = body?.status ? normalizeTaskStatus(body.status) : "todo";

  const task = await prisma.task.create({
    data: {
      title,
      description: typeof body?.description === "string" ? body.description.trim() || null : null,
      priority: body?.priority || "medium",
      status,
      planId,
      dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
      createdBy: ctx.id,
      assignedTo,
    },
    include: {
      plan: { select: { id: true, title: true, departmentId: true } },
      assignee: { select: { id: true, name: true, email: true } },
    },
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
    details: { title: task.title, planId, assignedTo },
    req,
  });

  return NextResponse.json(task);
}

export async function PATCH(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Task id is required" }, { status: 400 });

  const existing = await prisma.task.findUnique({
    where: { id },
    include: { plan: { select: { departmentId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  const isAssignee = existing.assignedTo === ctx.id;
  const inSameDept = !existing.plan?.departmentId || existing.plan.departmentId === ctx.departmentId;
  const canManage = ctx.flags.canAssignTasks && (isTop || inSameDept);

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

  if (canManage) {
    if (body?.title !== undefined) data.title = String(body.title).trim();
    if (body?.description !== undefined) data.description = body.description ? String(body.description).trim() : null;
    if (body?.priority !== undefined) data.priority = body.priority;
    if (body?.assignedTo !== undefined) data.assignedTo = body.assignedTo || null;
    if (body?.planId !== undefined) data.planId = body.planId || null;
    if (body?.dueDate !== undefined) {
      const d = body.dueDate ? new Date(body.dueDate) : null;
      data.dueDate = d && !isNaN(d.getTime()) ? d : null;
    }
  }

  const task = await prisma.task.update({
    where: { id },
    data,
    include: {
      plan: { select: { id: true, title: true, departmentId: true } },
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  const t = (key: string, vars?: Record<string, string>) => getApiMessage(locale, key, vars);
  if (canManage && body?.assignedTo && body.assignedTo !== existing.assignedTo) {
    await notifyAssigned(body.assignedTo, task.title, t);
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
  if (!ctx.flags.canAssignTasks) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  const existing = await prisma.task.findUnique({
    where: { id },
    include: { plan: { select: { departmentId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && existing.plan?.departmentId && existing.plan.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.task.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "task.delete",
    targetTable: "Task",
    targetId: id,
    details: { title: existing.title },
    req,
  });
  return NextResponse.json({ success: true });
}
