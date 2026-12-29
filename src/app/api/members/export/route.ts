import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import * as XLSX from "xlsx";
import { getApiMessage } from "@/lib/api-messages";
import { isAdmin } from "@/lib/auth-helpers";

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
    return NextResponse.json({ error: tReq(req, 'api.unauthorized') }, { status: 403 });
  }
  const safeCell = (v: string | null | undefined) => {
    const s = v ?? "";
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  };
  const members = await prisma.member.findMany({ orderBy: { createdAt: "desc" } });
  const rows = members.map((m: { nameAr: string; nameNl: string; birthYear: number; gender: string; originCity: string; whatsapp: string; nlProvincie: string; nlCity: string; expNl: string | null; expOutside: string | null; status: string; createdAt: Date }, i: number) => ({
    [tReq(req, 'export.number')]: i + 1,
    [tReq(req, 'export.nameAr')]: safeCell(m.nameAr),
    [tReq(req, 'export.nameNl')]: safeCell(m.nameNl),
    [tReq(req, 'export.birthYear')]: m.birthYear,
    [tReq(req, 'export.gender')]: safeCell(m.gender),
    [tReq(req, 'export.originCity')]: safeCell(m.originCity),
    [tReq(req, 'export.whatsapp')]: safeCell(m.whatsapp),
    [tReq(req, 'export.province')]: safeCell(m.nlProvincie),
    [tReq(req, 'export.city')]: safeCell(m.nlCity),
    [tReq(req, 'export.expNl')]: safeCell(m.expNl),
    [tReq(req, 'export.expOutside')]: safeCell(m.expOutside),
    [tReq(req, 'export.status')]: m.status === "accepted" ? tReq(req, 'export.statusAccepted') : m.status === "rejected" ? tReq(req, 'export.statusRejected') : tReq(req, 'export.statusPending'),
    [tReq(req, 'export.registrationDate')]: new Date(m.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : locale === 'nl' ? 'nl-NL' : 'en-US'),
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, tReq(req, 'export.sheetName'));
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="members-${Date.now()}.xlsx"`,
    },
  });
}
