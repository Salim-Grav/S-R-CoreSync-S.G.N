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
        const statusFilter = searchParams.get("status") || "all";
        const search = searchParams.get("search") || "";

        const where: Record<string, unknown> = {};
        if (statusFilter && statusFilter !== "all") {
            where.status = statusFilter;
        }
        if (search) {
            where.OR = [
                { title: { contains: search, mode: "insensitive" } },
                { excerpt: { contains: search, mode: "insensitive" } },
                { content: { contains: search, mode: "insensitive" } },
                { category: { contains: search, mode: "insensitive" } },
            ];
        }

        const posts = await prisma.post.findMany({
            where,
            orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
            take: 10000,
            include: {
                department: { select: { id: true, nameAr: true, nameNl: true, nameEn: true } },
                author: { select: { id: true, name: true, email: true } },
            },
        });

        const safeCell = (v: string | null | undefined) => {
            const s = v ?? "";
            return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        };

        const lines: string[] = [];
        const header = [
            tReq(req, "export.number"),
            tReq(req, "export.title"),
            tReq(req, "export.category"),
            tReq(req, "export.status"),
            tReq(req, "export.published"),
            tReq(req, "export.views"),
            tReq(req, "export.createdAt"),
            tReq(req, "export.author"),
            tReq(req, "export.department"),
            tReq(req, "export.source"),
            tReq(req, "export.slug"),
        ];
        lines.push(header.map((h) => `"${h.replace(/"/g, '""')}"`).join(","));

        posts.forEach((post: any, i: number) => {
            const row = [
                i + 1,
                safeCell(post.title),
                safeCell(post.category),
                post.status,
                post.published ? tReq(req, "export.yes") : tReq(req, "export.no"),
                post.views ?? 0,
                post.createdAt ? new Date(post.createdAt).toISOString().slice(0, 10) : "",
                safeCell(post.author?.name),
                safeCell(post.department?.[locale === "nl" ? "nameNl" : locale === "en" ? "nameEn" : "nameAr"]),
                safeCell(post.source),
                safeCell(post.slug),
            ];
            lines.push(row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
        });

        const csvContent = "\uFEFF" + lines.join("\r\n");

        return new NextResponse(csvContent, {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="articles-${Date.now()}.csv"`,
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
