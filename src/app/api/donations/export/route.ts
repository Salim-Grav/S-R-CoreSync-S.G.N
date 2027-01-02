import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import { generateCsv, buildCsvResponse } from "@/lib/export";
import { canReadFinancialLogs, getUserUnitAccess } from "@/lib/org-structure";

/** تصدير كل التبرعات كملف CSV — للقيادة/المالك، ولمالك الاطلاع المالي، ولجنة الرقابة الداخلية (قراءة فقط)، وبياناته من قاعدة البيانات. */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) {
    return NextResponse.json({ error: getApiMessage("ar", "api.unauthorized") }, { status: 401 });
  }
  const access = await getUserUnitAccess(ctx.id);
  if (!canReadFinancialLogs(ctx, access)) {
    return NextResponse.json({ error: getApiMessage("ar", "api.forbidden") }, { status: 403 });
  }

  const donations = await prisma.donation.findMany({ orderBy: { createdAt: "desc" } });

  const headers = [
    getApiMessage("ar", "export.number"),
    getApiMessage("ar", "export.name"),
    getApiMessage("ar", "export.email"),
    getApiMessage("ar", "export.phone"),
    getApiMessage("ar", "export.amount"),
    getApiMessage("ar", "export.currency"),
    getApiMessage("ar", "export.paymentMethod"),
    getApiMessage("ar", "export.status"),
    getApiMessage("ar", "export.paidAt"),
    getApiMessage("ar", "export.createdAt"),
  ];

  const rows = donations.map((d, i) => [
    i + 1,
    d.name,
    d.email,
    d.phone,
    d.amount,
    d.currency,
    d.paymentMethod,
    d.status,
    d.paidAt ? new Date(d.paidAt).toISOString().slice(0, 10) : "",
    new Date(d.createdAt).toISOString().slice(0, 10),
  ]);

  const csvContent = generateCsv({
    fileName: `donations-${Date.now()}`,
    headers,
    rows,
  });

  // تسجيل عملية التصدير المالية في سجل التدقيق
  const { recordAuditLog } = await import("@/lib/audit");
  await recordAuditLog({
    userId: ctx.id,
    action: "donations.export",
    targetTable: "Donation",
    targetId: null,
    details: { count: donations.length, readOnly: access.auditReadOnly },
    req,
  });

  return buildCsvResponse(csvContent, `donations-${Date.now()}`);
}
