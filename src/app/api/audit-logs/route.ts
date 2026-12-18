import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getUserUnitAccess } from "@/lib/org-structure";
import { shouldHideUserAccount } from "@/lib/rbac-roles";

/**
 * GET /api/audit-logs — سجل التدقيق.
 * - القيادة/المالك: كل السجلات.
 * - أصحاب canViewReports: سجلات أعضاء مكتبهم أو عملياتهم.
 * - أعضاء «لجنة الرقابة الداخلية»: اطلاع وتدقيق (قراءة فقط) على كل السجلات بلا أي صلاحية كتابة.
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  const canView = Boolean(ctx.flags.canViewReports) || access.auditReadOnly || ctx.isSystemOwner || ctx.roleLevel <= 1;
  if (!canView) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 100, 200);
  const action = searchParams.get("action")?.trim();
  const targetTable = searchParams.get("targetTable")?.trim();

  const where: any = {};
  if (action) where.action = { contains: action };
  if (targetTable) where.targetTable = targetTable;

  // غير المالك/القيادة (وغير لجنة الرقابة الداخلية) يطّلع فقط على سجلات أعضاء مكتبه أو عملياته هو
  const fullRead = ctx.isSystemOwner || ctx.roleLevel <= 1 || access.auditReadOnly;
  if (!fullRead) {
    if (ctx.departmentId) {
      where.OR = [
        { userId: ctx.id },
        { user: { departmentId: ctx.departmentId } },
      ];
    } else {
      where.userId = ctx.id;
    }
  }

  const rawLogs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: {
        select: { id: true, name: true, email: true, roleLevel: true, departmentId: true },
      },
    },
  });

  const logs = rawLogs.filter((log) => !shouldHideUserAccount(log.user?.email));
  return NextResponse.json({ logs, readOnly: !ctx.isSystemOwner && ctx.roleLevel > 1 && access.auditReadOnly });
}
