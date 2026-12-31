import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getApiMessage } from "@/lib/api-messages";
import { isAdmin } from "@/lib/auth-helpers";

function tReq(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    return getApiMessage(locale, key, vars);
}

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
            return NextResponse.json({ error: tReq(req, "api.unauthorized") }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const search = searchParams.get("search") || "";
        const status = searchParams.get("status") || "all";

        const where: Record<string, unknown> = {};
        if (search) {
            where.OR = [
                { nameAr: { contains: search, mode: "insensitive" } },
                { nameNl: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { whatsapp: { contains: search, mode: "insensitive" } },
            ];
        }
        if (status !== "all") {
            where.status = status;
        }

        const members = await prisma.member.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 10000,
        });

        const safeCell = (v: string | null | undefined) => {
            const s = v ?? "";
            return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        };

        const lines: string[] = [];
        const header = [
            tReq(req, "export.number"),
            tReq(req, "export.nameAr"),
            tReq(req, "export.nameNl"),
            tReq(req, "export.email"),
            tReq(req, "export.whatsapp"),
            tReq(req, "export.originCity"),
            tReq(req, "export.province"),
            tReq(req, "export.city"),
            tReq(req, "export.status"),
            tReq(req, "export.plan"),
            tReq(req, "export.membershipExpiresAt"),
            tReq(req, "export.registrationDate"),
        ];
        lines.push(header.map((h) => `"${h.replace(/"/g, '""')}"`).join(","));

        members.forEach((m: any, i: number) => {
            const row = [
                i + 1,
                safeCell(m.nameAr),
                safeCell(m.nameNl),
                safeCell(m.email),
                safeCell(m.whatsapp),
                safeCell(m.originCity),
                safeCell(m.nlProvincie),
                safeCell(m.nlCity),
                m.status === "accepted" ? tReq(req, "export.statusAccepted") : m.status === "rejected" ? tReq(req, "export.statusRejected") : tReq(req, "export.statusPending"),
                safeCell(m.plan),
                m.membershipExpiresAt ? new Date(m.membershipExpiresAt).toISOString().slice(0, 10) : "",
                new Date(m.createdAt).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-US"),
            ];
            lines.push(row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
        });

        const csvContent = "\uFEFF" + lines.join("\r\n");

        return new NextResponse(csvContent, {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="members-${Date.now()}.csv"`,
            },
        });
    } catch (e) {
        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        return NextResponse.json(
            { error: getApiMessage(locale, "api.serverError") },
            { status: 500 }
        );
    }
}
