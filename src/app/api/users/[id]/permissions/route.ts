import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { prisma } from "@/lib/db";
import {
  canActorManageTarget,
  EMPTY_PERMISSION_FLAGS,
  PERMISSION_FLAG_KEYS,
  type PermissionFlagKey,
} from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      roleLevel: true,
      departmentId: true,
      isSystemOwner: true,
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
    },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && user.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    userId: user.id,
    roleLevel: user.roleLevel,
    departmentId: user.departmentId,
    flags: user.permissions ?? { ...EMPTY_PERMISSION_FLAGS },
  });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, roleLevel: true, departmentId: true, isSystemOwner: true },
  });
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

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
      targetTable: "UserPermission",
      targetId: id,
      details: { reason: "hierarchy_violation_permissions" },
      req,
    });
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const rawFlags = body?.flags ?? body ?? {};
  const nextFlags: Record<PermissionFlagKey, boolean> = { ...EMPTY_PERMISSION_FLAGS };
  for (const key of PERMISSION_FLAG_KEYS) {
    nextFlags[key] = Boolean(rawFlags[key]);
  }

  const updated = await prisma.userPermission.upsert({
    where: { userId: id },
    update: nextFlags,
    create: { userId: id, ...nextFlags },
  });

  await recordAuditLog({
    userId: ctx.id,
    action: "permissions.update",
    targetTable: "UserPermission",
    targetId: id,
    details: nextFlags,
    req,
  });

  return NextResponse.json({ message: "Permissions updated", flags: updated });
}
