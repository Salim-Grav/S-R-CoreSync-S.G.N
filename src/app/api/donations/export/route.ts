import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import { canReadFinancialLogs, getUserUnitAccess } from "@/lib/org-structure";

/** تصدير كل التبرعات كملف CSV — للقيادة/المالك، ولمالك الاطلاع المالي، ولجنة الرقابة الداخلية (قراءة فقط)، وبياناته من قاعدة البيانات. */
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

  const donations = await prisma.donation.findMany({ orderBy: { createdAt: "desc" } });
  const cell = (value: unknown) => {
    const raw = value == null ? "" : String(value);
    const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["id", "name", "email", "phone", "amount", "currency", "paymentMethod", "status", "paidAt", "createdAt"];
  const lines = [
    header.join(","),
    ...donations.map((d) =>
      [
        d.id, d.name, d.email, d.phone, d.amount, d.currency, d.paymentMethod,
        d.status, d.paidAt?.toISOString() ?? "", d.createdAt.toISOString(),
      ]
        .map(cell)
        .join(","),
    ),
  ];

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

  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="donations.csv"',
      "Cache-Control": "no-store",
    },
  });
}
