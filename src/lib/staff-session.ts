import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * أدوار الطاقم المسموح لها بإدارة بطاقات العضوية والتحقق منها داخلياً
 * من لوحة التحكم، حتى لو كانت خدمة البطاقات متوقفة مؤقتاً في الواجهة العامة.
 */
export const CARD_STAFF_ROLES = new Set(["admin", "editor"]);

export function isCardStaffRole(role: unknown): boolean {
  return typeof role === "string" && CARD_STAFF_ROLES.has(role);
}

/**
 * يعيد دور الطاقم إن وُجدت جلسة admin/editor صالحة، وإلا null.
 * لا يرمي استثناءً أبداً (بعض السياقات بلا طلب/جلسة).
 */
export async function getStaffSessionRole(): Promise<string | null> {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as { role?: unknown } | undefined)?.role;
    if (session?.user && isCardStaffRole(role)) return role as string;
  } catch {
    // لا جلسة متاحة
  }
  return null;
}

/** هل الطلب الحالي من طاقم الموقع (admin/editor)؟ */
export async function isStaffSession(): Promise<boolean> {
  return (await getStaffSessionRole()) !== null;
}
