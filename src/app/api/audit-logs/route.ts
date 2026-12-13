import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.flags.canViewReports) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 100, 200);
  const action = searchParams.get("action")?.trim();
  const targetTable = searchParams.get("targetTable")?.trim();

  const where: any = {};
  if (action) where.action = { contains: action };
  if (targetTable) where.targetTable = targetTable;

  // غير المالك/القيادة يطّلع فقط على سجلات أعضاء مكتبه أو عملياته هو
  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1)) {
    if (ctx.departmentId) {
      where.OR = [
        { userId: ctx.id },
        { user: { departmentId: ctx.departmentId } },
      ];
    } else {
      where.userId = ctx.id;
    }
  }

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: {
        select: { id: true, name: true, email: true, roleLevel: true, departmentId: true },
      },
    },
  });

  return NextResponse.json({ logs });
}
