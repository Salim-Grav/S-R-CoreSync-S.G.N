import { authorize as permAuthorize, authorizeFlag, getUserAuthContext } from "./server-permissions";
import { hasCapability, type Permission, type PermissionFlagKey } from "./permissions";

export function isAdmin(role: string | undefined | null, roleLevel?: number | null): boolean {
  return role === "admin" || (typeof roleLevel === "number" && roleLevel <= 1);
}

export function isEditor(role: string | undefined | null, roleLevel?: number | null): boolean {
  return role === "admin" || role === "editor" || (typeof roleLevel === "number" && roleLevel <= 2);
}

export async function requireAuthorize(
  userId: string | undefined,
  permission: Permission
): Promise<boolean> {
  if (!userId) return false;
  return permAuthorize(userId, permission);
}

export async function requireFlag(
  userId: string | undefined,
  flag: PermissionFlagKey
): Promise<boolean> {
  if (!userId) return false;
  return authorizeFlag(userId, flag);
}

export { getUserAuthContext };

export function checkPermission(
  role: string,
  _userPermissions: string[],
  permission: Permission
): boolean {
  return hasCapability({ role, status: "active" }, permission);
}
