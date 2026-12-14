import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { canReadFinancialLogs, getUserUnitAccess } from "@/lib/org-structure";

/**
 * GET /api/donations — سجل التبرعات (قراءة).
 * متاح للقيادة/المالك، ولمالك صلاحية الاطلاع على السجلات المالية (canReadFinance)،
 * ولأعضاء «لجنة الرقابة الداخلية» للقراءة والتدقيق فقط.
 */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const access = await getUserUnitAccess(ctx.id);
  if (!canReadFinancialLogs(ctx, access)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const skip = parseInt(searchParams.get("skip") || "0", 10);
  const take = parseInt(searchParams.get("take") || "50", 10);

  const [donations, total] = await Promise.all([
    prisma.donation.findMany({
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.donation.count(),
  ]);

  return NextResponse.json({ donations, total, skip, take, readOnly: access.auditReadOnly });
}
