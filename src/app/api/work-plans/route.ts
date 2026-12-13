import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { WORK_PLAN_STATUSES } from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const departmentId = searchParams.get("departmentId");
  const status = searchParams.get("status");

  const where: any = {};
  if (status && WORK_PLAN_STATUSES.includes(status as any)) where.status = status;

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  if (isTop) {
    if (departmentId) where.departmentId = departmentId;
  } else {
    // المستوى ٢ و ٣ يطّلعون على خطط مكتبهم أو الخطط التي تحتوي مهام مُسندة إليهم
    where.OR = [
      ...(ctx.departmentId ? [{ departmentId: ctx.departmentId }] : []),
      { tasks: { some: { assignedTo: ctx.id } } },
    ];
  }

  const plans = await prisma.workPlan.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      tasks: {
        orderBy: { createdAt: "desc" },
        select: { id: true, title: true, status: true, priority: true, dueDate: true, assignedTo: true },
      },
    },
  });

  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.flags.canCreateWorkPlans) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : null;
  const requestedDept = typeof body?.departmentId === "string" ? body.departmentId.trim() : "";
  const departmentId = ctx.isSystemOwner || ctx.roleLevel <= 1
    ? (requestedDept || ctx.departmentId || "")
    : (ctx.departmentId || "");

  if (!title || !departmentId) {
    return NextResponse.json({ error: "Title and departmentId are required" }, { status: 400 });
  }
  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && requestedDept && requestedDept !== ctx.departmentId) {
    return NextResponse.json({ error: "Cannot create work plan for another department" }, { status: 403 });
  }

  const status = WORK_PLAN_STATUSES.includes(body?.status) ? body.status : "active";
  const startDate = body?.startDate ? new Date(body.startDate) : null;
  const endDate = body?.endDate ? new Date(body.endDate) : null;
  const taskTitle = typeof body?.taskTitle === "string" ? body.taskTitle.trim() : "";
  const assignedTo = typeof body?.assignedTo === "string" && body.assignedTo.trim() ? body.assignedTo.trim() : null;
  const dueDate = body?.dueDate ? new Date(body.dueDate) : null;

  const plan = await prisma.workPlan.create({
    data: {
      departmentId,
      createdById: ctx.id,
      title,
      description,
      status,
      startDate: startDate && !isNaN(startDate.getTime()) ? startDate : null,
      endDate: endDate && !isNaN(endDate.getTime()) ? endDate : null,
    },
    include: {
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  let createdTask: { id: string } | null = null;
  if (taskTitle && ctx.flags.canAssignTasks) {
    createdTask = await prisma.task.create({
      data: {
        planId: plan.id,
        title: taskTitle,
        status: "todo",
        priority: "medium",
        createdBy: ctx.id,
        assignedTo,
        dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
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
    details: { title: plan.title, departmentId, taskId: createdTask?.id || null },
    req,
  });

  return NextResponse.json({ plan, task: createdTask }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.flags.canCreateWorkPlans) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "WorkPlan id required" }, { status: 400 });

  const existing = await prisma.workPlan.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && existing.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body?.title === "string" && body.title.trim()) data.title = body.title.trim();
  if (body?.description !== undefined) data.description = typeof body.description === "string" ? body.description.trim() || null : null;
  if (WORK_PLAN_STATUSES.includes(body?.status)) data.status = body.status;
  if (body?.startDate !== undefined) {
    const d = body.startDate ? new Date(body.startDate) : null;
    data.startDate = d && !isNaN(d.getTime()) ? d : null;
  }
  if (body?.endDate !== undefined) {
    const d = body.endDate ? new Date(body.endDate) : null;
    data.endDate = d && !isNaN(d.getTime()) ? d : null;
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
  if (!ctx.flags.canCreateWorkPlans) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "WorkPlan id required" }, { status: 400 });

  const existing = await prisma.workPlan.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && existing.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.workPlan.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "work_plan.delete",
    targetTable: "WorkPlan",
    targetId: id,
    details: { title: existing.title },
    req,
  });

  return NextResponse.json({ success: true });
}
