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

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
    }

    try {
        const { id } = await params;
        const body = await req.json();
        const { action, note } = body;

        const allowedActions = ["approve", "request_changes", "publish", "fail"];
        if (!action || !allowedActions.includes(action)) {
            return NextResponse.json(
                { error: t(req, "api.invalidAction") },
                { status: 400 }
            );
        }

        const existing = await prisma.socialPost.findUnique({
            where: { id },
            include: { author: { select: { id: true, name: true, email: true } } },
        });
        if (!existing) {
            return NextResponse.json({ error: t(req, "api.notFound") }, { status: 404 });
        }

        let status: string = existing.status;
        let approvedById: string | null = null;
        let approvedAt: Date | null = null;
        let publishedAt: Date | null = null;

        if (action === "approve") {
            status = "approved";
            approvedById = session.user.id;
            approvedAt = new Date();
        } else if (action === "request_changes") {
            status = "changes_requested";
        } else if (action === "publish") {
            status = "published";
            publishedAt = new Date();
        } else if (action === "fail") {
            status = "failed";
        }

        const updated = await prisma.socialPost.update({
            where: { id },
            data: {
                status,
                approvedById,
                approvedAt,
                boardNote: typeof note === "string" ? note.trim().slice(0, 1000) : null,
                publishedAt,
            },
            include: {
                author: { select: { id: true, name: true, email: true } },
                approvedBy: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: session.user.id,
            action: `social_post_${action}`,
            targetTable: "social_posts",
            targetId: updated.id,
            details: { title: updated.title, status, note, locale: updated.locale },
            req,
        });

        return NextResponse.json({ ok: true, post: updated });
    } catch (err) {
        console.error("API/social-posts/[id]/review error:", err);
        return NextResponse.json({ error: t(req, "api.serverError") }, { status: 500 });
    }
}
