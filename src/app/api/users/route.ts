import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import {
  canActorManageTarget,
  defaultFlagsForLevel,
  DEFAULT_SUB_ROLE_TITLE,
  normalizeRoleLevel,
  PERMISSION_FLAG_KEYS,
  roleFromLevel,
  USER_STATUSES,
  type PermissionFlagKey,
} from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";
import { USER_MEMBERSHIP_TYPES, computeSubscriptionExpiry } from "@/lib/service-quota";
import { filterHiddenUsers } from "@/lib/rbac-roles";

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  location: true,
  role: true,
  departmentId: true,
  roleLevel: true,
  subRoleTitle: true,
  status: true,
  isSystemOwner: true,
  membershipType: true,
  freeUsesCount: true,
  membershipExpiresAt: true,
  lastLoginAt: true,
  createdAt: true,
  department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
  accounts: {
    select: {
      provider: true,
    },
  },
  permissions: {
    select: {
      canManageDepartmentMembers: true,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canWriteContent: true,
      canApprovePublish: true,
      canViewReports: true,
      canManageMembershipCards: true,
    },
  },
} as const;

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
  const offset = Number(searchParams.get("offset")) || 0;
  const search = searchParams.get("search")?.trim();
  const departmentId = searchParams.get("departmentId")?.trim();
  const roleLevelParam = searchParams.get("roleLevel");
  const statusParam = searchParams.get("status");

  const where: any = {};
  if (ctx.isSystemOwner || ctx.roleLevel <= 1) {
    if (departmentId) where.departmentId = departmentId;
  } else {
    // مدير المكتب (مستوى 2) يدير أعضاء مكتبه فقط
    where.departmentId = ctx.departmentId || "__none__";
  }

  if (roleLevelParam !== null && roleLevelParam !== "") {
    where.roleLevel = normalizeRoleLevel(roleLevelParam);
  }
  if (statusParam && USER_STATUSES.includes(statusParam as any)) {
    where.status = statusParam;
  }
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { email: { contains: search } },
      { subRoleTitle: { contains: search } },
    ];
  }

  const [rawUsers, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: USER_SELECT,
      orderBy: [{ roleLevel: "asc" }, { createdAt: "desc" }],
      take: limit,
      skip: offset,
    }),
    prisma.user.count({ where }),
  ]);

  const users = filterHiddenUsers(rawUsers);
  return NextResponse.json({ users, total, limit, offset });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const roleLevel = normalizeRoleLevel(body?.roleLevel ?? 3);
  const departmentId = ctx.isSystemOwner || ctx.roleLevel <= 1
    ? (typeof body?.departmentId === "string" && body.departmentId.trim() ? body.departmentId.trim() : null)
    : ctx.departmentId;
  const subRoleTitle = typeof body?.subRoleTitle === "string" && body.subRoleTitle.trim()
    ? body.subRoleTitle.trim()
    : DEFAULT_SUB_ROLE_TITLE;
  const status = USER_STATUSES.includes(body?.status) ? body.status : "active";

  if (!name || !email || password.length < 8) {
    return NextResponse.json({ error: "Name, email, and 8+ char password are required" }, { status: 400 });
  }

  const canManage = canActorManageTarget(
    {
      id: ctx.id,
      roleLevel: ctx.roleLevel,
      departmentId: ctx.departmentId,
      isSystemOwner: ctx.isSystemOwner,
      canManageDepartmentMembers: ctx.flags.canManageDepartmentMembers,
    },
    { id: "__new__", roleLevel, departmentId, isSystemOwner: false },
    roleLevel
  );
  if (!canManage) {
    return NextResponse.json({ error: "Cannot create user at this level or department" }, { status: 403 });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return NextResponse.json({ error: "Email already exists" }, { status: 409 });

    const hashedPassword = await bcrypt.hash(password, 12);
    const defaultFlags = defaultFlagsForLevel(roleLevel);
    const permInput: Record<PermissionFlagKey, boolean> = { ...defaultFlags };
    if (body?.permissions && typeof body.permissions === "object") {
      for (const k of PERMISSION_FLAG_KEYS) {
        if (typeof body.permissions[k] === "boolean") permInput[k] = body.permissions[k];
      }
    }

    const created = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        phone: typeof body?.phone === "string" ? body.phone.trim() || null : null,
        location: typeof body?.location === "string" ? body.location.trim() || null : null,
        role: roleFromLevel(roleLevel),
        roleLevel,
        departmentId,
        subRoleTitle,
        status,
        isSystemOwner: roleLevel === 0 && ctx.isSystemOwner && Boolean(body?.isSystemOwner),
        permissions: { create: permInput },
      },
      select: USER_SELECT,
    });

    await recordAuditLog({
      userId: ctx.id,
      action: "user.create",
      targetTable: "User",
      targetId: created.id,
      details: { email, roleLevel, departmentId, status, actorRole: ctx.role },
      req,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "User id is required" }, { status: 400 });

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, roleLevel: true, departmentId: true, isSystemOwner: true },
  });
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const nextLevel =
    body?.roleLevel !== undefined
      ? normalizeRoleLevel(body.roleLevel)
      : body?.role === "admin"
        ? 1
        : body?.role === "editor"
          ? 2
          : body?.role === "member"
            ? 3
            : undefined;

  const allowed = canActorManageTarget(
    {
      id: ctx.id,
      roleLevel: ctx.roleLevel,
      departmentId: ctx.departmentId,
      isSystemOwner: ctx.isSystemOwner,
      canManageDepartmentMembers: ctx.flags.canManageDepartmentMembers,
    },
    target,
    nextLevel
  );
  if (!allowed) {
    await recordAuditLog({
      userId: ctx.id,
      action: "UNAUTHORIZED_ATTEMPT",
      targetTable: "User",
      targetId: id,
      details: { reason: "hierarchy_violation_patch", nextLevel },
      req,
    });
    return NextResponse.json({ error: "Forbidden by organizational hierarchy" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (nextLevel !== undefined) {
    data.roleLevel = nextLevel;
    data.role = roleFromLevel(nextLevel);
  }
  if (body?.departmentId !== undefined && (ctx.isSystemOwner || ctx.roleLevel <= 1)) {
    data.departmentId = body.departmentId || null;
  }
  if (typeof body?.subRoleTitle === "string" && body.subRoleTitle.trim()) {
    data.subRoleTitle = body.subRoleTitle.trim();
  }
  if (USER_STATUSES.includes(body?.status)) {
    data.status = body.status;
  }
  if (typeof body?.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (body?.phone !== undefined) data.phone = body.phone ? String(body.phone).trim() : null;
  if (body?.location !== undefined) data.location = body.location ? String(body.location).trim() : null;
  if (typeof body?.isSystemOwner === "boolean" && (ctx.isSystemOwner || ctx.roleLevel === 0)) {
    data.isSystemOwner = body.isSystemOwner;
  }
  if (ctx.isSystemOwner || ctx.roleLevel <= 1) {
    if (typeof body?.activateMonths === "number" && Number.isFinite(body.activateMonths) && body.activateMonths > 0) {
      data.membershipType = "active_member";
      data.membershipExpiresAt = computeSubscriptionExpiry(body.activateMonths);
      data.status = "active";
    } else if (USER_MEMBERSHIP_TYPES.includes(body?.membershipType)) {
      data.membershipType = body.membershipType;
      if (body.membershipType === "active_member" && body?.membershipExpiresAt === undefined) {
        data.membershipExpiresAt = computeSubscriptionExpiry(12);
      }
    }
    if (typeof body?.freeUsesCount === "number" && Number.isFinite(body.freeUsesCount) && body.freeUsesCount >= 0) {
      data.freeUsesCount = Math.floor(body.freeUsesCount);
    }
    if (body?.membershipExpiresAt !== undefined) {
      data.membershipExpiresAt = body.membershipExpiresAt ? new Date(body.membershipExpiresAt) : null;
    }
  }

  const updated = await prisma.user.update({ where: { id }, data, select: USER_SELECT });
  await recordAuditLog({
    userId: ctx.id,
    action: "user.update",
    targetTable: "User",
    targetId: id,
    details: { ...data, actorRole: ctx.role },
    req,
  });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (id === ctx.id) return NextResponse.json({ error: t(req, "api.cannotDeleteSelf") }, { status: 400 });

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, roleLevel: true, departmentId: true, isSystemOwner: true },
  });
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (target.isSystemOwner) {
    return NextResponse.json({ error: "Cannot delete system owner" }, { status: 403 });
  }

  const allowed = canActorManageTarget(
    {
      id: ctx.id,
      roleLevel: ctx.roleLevel,
      departmentId: ctx.departmentId,
      isSystemOwner: ctx.isSystemOwner,
      canManageDepartmentMembers: ctx.flags.canManageDepartmentMembers,
    },
    target
  );
  if (!allowed) {
    await recordAuditLog({
      userId: ctx.id,
      action: "UNAUTHORIZED_ATTEMPT",
      targetTable: "User",
      targetId: id,
      details: { reason: "hierarchy_violation_delete" },
      req,
    });
    return NextResponse.json({ error: "Forbidden by organizational hierarchy" }, { status: 403 });
  }

  await prisma.user.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "user.delete",
    targetTable: "User",
    targetId: id,
    details: { email: target.email, actorRole: ctx.role },
    req,
  });
  return NextResponse.json({ success: true });
}
