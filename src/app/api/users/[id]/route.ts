import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { prisma } from "@/lib/db";
import {
  canActorManageTarget,
  normalizeRoleLevel,
  roleFromLevel,
  USER_STATUSES,
} from "@/lib/org-rbac";
import { recordAuditLog } from "@/lib/audit";
import { USER_MEMBERSHIP_TYPES, computeSubscriptionExpiry } from "@/lib/service-quota";
import { assignNextMembershipNumbers, resolveProvinceCode } from "@/lib/member-activation";
import { invalidateProvinceStatsCache } from "@/lib/province-stats-cache";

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
      bio: true,
      createdAt: true,
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      permissions: true,
    },
  });

  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && user.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(user);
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
    select: { id: true, roleLevel: true, departmentId: true, isSystemOwner: true, membershipNumber: true, location: true },
  });
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const nextLevel = body?.roleLevel !== undefined ? normalizeRoleLevel(body.roleLevel) : undefined;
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
      details: { reason: "hierarchy_violation_put", nextLevel },
      req,
    });
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
  if (typeof body?.provinceCode === "string" && body.provinceCode.trim()) {
    data.provinceCode = resolveProvinceCode(body.provinceCode) ?? body.provinceCode.trim().toUpperCase();
  }
  if ((data.status === "active" || body?.status === "active") && !target.membershipNumber) {
    const next = await assignNextMembershipNumbers();
    data.membershipNumber = next.membershipNumber;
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

  const user = await prisma.user.update({
    where: { id },
    data,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      departmentId: true,
      roleLevel: true,
      subRoleTitle: true,
      status: true,
      provinceCode: true,
      membershipNumber: true,
      isSystemOwner: true,
      membershipType: true,
      freeUsesCount: true,
      membershipExpiresAt: true,
    },
  });

  if (data.status !== undefined || data.provinceCode !== undefined) {
    invalidateProvinceStatsCache();
  }

  await recordAuditLog({
    userId: ctx.id,
    action: "user.update",
    targetTable: "User",
    targetId: id,
    details: data,
    req,
  });

  return NextResponse.json(user);
}
