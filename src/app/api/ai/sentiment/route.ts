import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin, isEditor } from "@/lib/auth-helpers";
import { analyzeSentiment } from "@/lib/ai/text";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

const sentimentLimiter = createSharedRateLimiter({ maxRequests: 15, windowMs: 60_000, name: "ai-sentiment", failClosed: true });

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(isAdmin(role) || isEditor(role))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const limited = await tooManyShared(sentimentLimiter, session.user.id);
  if (limited) return limited;

  try {
    const { action, postId } = await req.json();

    if (action === "analyze-all") {
      const comments = await prisma.comment.findMany({
        where: { parentId: null },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      const formatted = comments.map((c: { author: string; content: string }) => ({ author: c.author || t(req, 'common.anonymous'), content: c.content }));
      const analysis = await analyzeSentiment(formatted);
      return NextResponse.json({ result: analysis, total: comments.length });
    }

    if (action === "analyze-post" && postId) {
      const comments = await prisma.comment.findMany({
        where: { postId, parentId: null },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
      const formatted = comments.map((c: { author: string; content: string }) => ({ author: c.author || t(req, 'common.anonymous'), content: c.content }));
      const analysis = await analyzeSentiment(formatted);
      return NextResponse.json({ result: analysis, total: comments.length });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (e: unknown) {
    logger.error("API/ai/sentiment", e);
    return NextResponse.json({ error: "AI error" }, { status: 500 });
  }
}
