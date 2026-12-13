import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin, isEditor } from "@/lib/auth-helpers";
import { generateTaskSuggestion, analyzeTask } from "@/lib/ai/tasks";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

const suggestLimiter = createSharedRateLimiter({ maxRequests: 15, windowMs: 60_000, name: "ai-suggest", failClosed: true });

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key, vars);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(isAdmin(role) || isEditor(role))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const limited = await tooManyShared(suggestLimiter, session.user.id);
  if (limited) return limited;

  try {
    const { action, prompt } = await req.json();
    if (action === "suggest") {
      const suggestion = await generateTaskSuggestion(prompt || t(req, 'ai.defaultSuggestPrompt'));
      return NextResponse.json({ result: suggestion });
    }
    if (action === "analyze") {
      const tasks = await prisma.task.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
      const analysis = await analyzeTask(JSON.stringify(tasks));
      return NextResponse.json({ result: analysis });
    }
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (e: unknown) {
    logger.error("API/ai/suggest", e);
    return NextResponse.json({ error: "AI service error", result: t(req, 'ai.suggestError') }, { status: 500 });
  }
}
