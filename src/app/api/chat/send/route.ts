import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getApiMessage } from "@/lib/api-messages";
import { sendPushToUser } from "@/lib/notifications/push";
import { logger } from "@/lib/logger";

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key, vars);
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { receiverId, message } = await req.json();
    if (!receiverId || typeof receiverId !== "string" || typeof message !== "string" || !message.trim()) {
      return NextResponse.json({ error: "receiverId and message are required" }, { status: 400 });
    }
    const senderId = user.id;
    const senderName = user.name || t(req, "api.newMessageFromSomeone");
    const chatMessage = await prisma.chatMessage.create({
      data: { senderId, receiverId, message: message.trim().slice(0, 2000) },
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
      body: t(req, "api.newMessageFrom", { name: senderName }) + ": " + message.trim().slice(0, 50),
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
