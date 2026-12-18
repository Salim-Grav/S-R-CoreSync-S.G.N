import { prisma } from "@/lib/db";
import {
  hasCapability,
  hasFlag,
  resolveFlags,
  type Permission,
  type PermissionFlagKey,
  type UserPermissionFlags,
} from "./permissions";

export interface AuthContext {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  roleLevel: number;
  departmentId: string | null;
  subRoleTitle: string;
  status: string;
  isSystemOwner: boolean;
  flags: UserPermissionFlags;
}

import { isSpecialFullAdmin } from "./rbac-roles";

export async function getUserAuthContext(userId: string | undefined): Promise<AuthContext | null> {
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      roleLevel: true,
      departmentId: true,
      subRoleTitle: true,
      status: true,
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

  if (!user) return null;

  const specialAdmin = isSpecialFullAdmin(user.email);
  const effectiveIsSystemOwner = user.isSystemOwner || specialAdmin;
  const effectiveRoleLevel = specialAdmin ? 0 : user.roleLevel;

  const flags = resolveFlags({
    roleLevel: effectiveRoleLevel,
    role: specialAdmin ? "admin" : user.role,
    status: user.status,
    isSystemOwner: effectiveIsSystemOwner,
    flags: user.permissions,
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: specialAdmin ? "admin" : user.role,
    roleLevel: effectiveRoleLevel,
    departmentId: user.departmentId,
    subRoleTitle: user.subRoleTitle,
    status: user.status,
    isSystemOwner: effectiveIsSystemOwner,
    flags,
  };
}

export async function authorize(
  userId: string | undefined,
  permission: Permission
): Promise<boolean> {
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
  return hasCapability(ctx, permission);
}

export async function authorizeFlag(
  userId: string | undefined,
  flag: PermissionFlagKey
): Promise<boolean> {
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
  return hasFlag(ctx, flag);
}

export function getModuleFromPermission(perm: Permission): string {
  return perm.split(".")[0];
}
