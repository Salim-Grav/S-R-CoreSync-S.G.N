import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";

function t(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    return getApiMessage(locale, key, vars);
}

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const locale = searchParams.get("locale") || "ar";
    const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
    const offset = Number(searchParams.get("offset")) || 0;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    where.locale = locale;

    const [posts, total] = await Promise.all([
        prisma.socialPost.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: limit,
            skip: offset,
            include: {
                author: { select: { id: true, name: true, email: true } },
                approvedBy: { select: { id: true, name: true, email: true } },
            },
        }),
        prisma.socialPost.count({ where }),
    ]);

    return NextResponse.json({ posts, total, limit, offset });
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
    }

    const body = await req.json();
    const { title, content, imageUrl, videoUrl, platforms, locale = "ar" } = body;

    if (!title || !content) {
        return NextResponse.json({ error: t(req, "api.invalidInput") }, { status: 400 });
    }

    const post = await prisma.socialPost.create({
        data: {
            title,
            content,
            imageUrl,
            videoUrl,
            platforms: Array.isArray(platforms) ? JSON.stringify(platforms) : platforms || "[]",
            status: "draft",
            authorId: session.user.id,
            locale,
        },
        include: {
            author: { select: { id: true, name: true, email: true } },
        },
    });

    await recordAuditLog({
        userId: session.user.id,
        action: "social_post_created",
        targetTable: "social_posts",
        targetId: post.id,
        details: { title, status: post.status, locale },
        req,
    });

    return NextResponse.json({ ok: true, post }, { status: 201 });
}
