import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getApiMessage } from "@/lib/api-messages";
import { sendPushToUser } from "@/lib/notifications/push";
import { logger } from "@/lib/logger";
import { endpointLimiters } from "@/lib/endpoint-limits";
import { tooManyShared } from "@/lib/request-guard";

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key, vars);
}

/**
 * POST /api/chat/send — إرسال رسالة داخلية.
 * S-03: حدّ ٣٠ رسالة/دقيقة + ٣٠٠ رسالة/يوم لكل مستخدم، والتحقق من المستقبل:
 * يجب أن يكون موجودًا وغير موقوف، وأن يكون عضوًا مقبولًا أو مزوّد خدمة أو من الطاقم،
 * أو أن تكون هناك محادثة سابقة معه (وإلا 403) — لم يعد أي مستخدم يراسل أي معرّف عشوائيًا.
 */
export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const minuteLimited = await tooManyShared(endpointLimiters.chatSend, user.id);
  if (minuteLimited) return minuteLimited;
  const dailyLimited = await tooManyShared(endpointLimiters.chatSendDaily, user.id);
  if (dailyLimited) return dailyLimited;

  try {
    const body = await req.json().catch(() => null);
    const receiverId = typeof body?.receiverId === "string" ? body.receiverId.trim() : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!receiverId || !message) {
      return NextResponse.json({ error: "receiverId and message are required" }, { status: 400 });
    }
    if (receiverId === user.id) {
      return NextResponse.json({ error: "Cannot send a message to yourself" }, { status: 400 });
    }

    const receiver = await prisma.user.findUnique({
      where: { id: receiverId },
      select: {
        id: true,
        role: true,
        roleLevel: true,
        status: true,
        members: { select: { id: true, status: true, isServiceProvider: true } },
      },
    });
    if (!receiver || receiver.status === "suspended") {
      return NextResponse.json({ error: "Receiver not found" }, { status: 404 });
    }

    const existingConversation = await prisma.chatMessage.findFirst({
      where: {
        OR: [
          { senderId: user.id, receiverId },
          { senderId: receiverId, receiverId: user.id },
        ],
      },
      select: { id: true },
    });

    const member = receiver.members ?? null;
    const receiverIsAcceptedMember = member?.status === "accepted";
    const receiverIsServiceProvider = Boolean(member?.isServiceProvider);
    const receiverIsStaff =
      receiver.role === "admin" ||
      receiver.role === "editor" ||
      receiver.role === "moderator" ||
      (receiver.roleLevel ?? 3) <= 2;

    if (!existingConversation && !receiverIsAcceptedMember && !receiverIsServiceProvider && !receiverIsStaff) {
      return NextResponse.json({ error: "Messaging this user is not allowed" }, { status: 403 });
    }

    const senderId = user.id;
    const senderName = user.name || t(req, "api.newMessageFromSomeone");
    const text = message.slice(0, 2000);
    const chatMessage = await prisma.chatMessage.create({
      data: { senderId, receiverId, message: text },
    });
    await prisma.notification.create({
      data: {
        userId: receiverId,
        title: t(req, "chat.newMessage"),
        message: t(req, "api.newMessageFrom", { name: senderName }),
        link: "/messages",
      },
    });

    await sendPushToUser(receiverId, {
      title: t(req, "chat.newMessage"),
      body: t(req, "api.newMessageFrom", { name: senderName }) + ": " + text.slice(0, 50),
      data: {
        type: "chat",
        senderId,
        senderName: user.name,
        link: "/messages",
      },
    });

    return NextResponse.json(chatMessage, { status: 201 });
  } catch (e: unknown) {
    logger.error("API/chat/send", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
