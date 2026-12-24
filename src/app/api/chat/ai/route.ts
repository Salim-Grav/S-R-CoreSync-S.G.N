import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getOrCreateSession, sendAIMessage } from "@/lib/ai/chat";
import { getSessionUser } from "@/lib/mobile-auth";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { applyGuardrails } from "@/lib/guardrails";
import { logger } from "@/lib/logger";
import { logAIUsage } from "@/lib/ai/usage";

const chatLimiter = createSharedRateLimiter({ maxRequests: 30, windowMs: 60_000, name: "ai-chat", failClosed: false });

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");

  const where: any = { userId: user.id };
  if (sessionId) where.id = sessionId;

  const sessions = await prisma.chatAISession.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 50 } },
    take: sessionId ? 1 : 10,
  });

  return NextResponse.json(sessionId ? sessions[0] || null : sessions);
}

export async function POST(req: Request) {
  const started = Date.now();
  let userLocale = "ar";
  let status = "success";
  let errorText: string | null = null;
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await chatLimiter.isLimited(user.id)) {
    const retryAfter = Math.ceil(((await chatLimiter.getResetTime(user.id)) - Date.now()) / 1000);
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${retryAfter}s.` },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  try {
    const { message, sessionId, locale, persona } = await req.json();
    if (!message?.trim()) {
      return NextResponse.json({ error: "message is required" }, { status: 400 });
    }

    const guarded = applyGuardrails({
      messages: [{ role: "user", content: message.trim() }],
    });

    if (guarded.blocked) {
      return NextResponse.json(
        { error: guarded.reason || "Message blocked by guardrails" },
        { status: 400 }
      );
    }

    const cleanMessage = guarded.messages[0].content;

    // A session ID supplied by the client must belong to the authenticated user.
    if (sessionId) {
      const owned = await prisma.chatAISession.findFirst({
        where: { id: sessionId, userId: user.id },
        select: { id: true },
      });
      if (!owned) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    userLocale = typeof locale === "string" ? locale : "ar";
    const sid = sessionId || await getOrCreateSession(user.id, persona);
    const userName = user.name || user.email || "User";

    const { reply, sources } = await sendAIMessage(sid, user.id, cleanMessage, userLocale, userName, persona);

    return NextResponse.json({ reply, sessionId: sid, sources });
  } catch (e: any) {
    status = "error";
    errorText = e instanceof Error ? e.message.slice(0, 300) : "unknown_error";
    logger.error("API/chat/ai", "AI chat error:", e);
    return NextResponse.json({ error: e.message || "Internal server error" }, { status: 500 });
  } finally {
    await logAIUsage({
      userId: user?.id,
      route: "/api/chat/ai",
      locale: userLocale,
      status,
      latencyMs: Date.now() - started,
      error: errorText,
    });
  }
}
