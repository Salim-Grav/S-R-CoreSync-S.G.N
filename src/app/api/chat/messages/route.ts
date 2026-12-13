import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const withId = searchParams.get("with");
  if (!withId) {
    return NextResponse.json({ error: "Query param 'with' is required" }, { status: 400 });
  }
  const userId = user.id;
  const messages = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: userId, receiverId: withId },
        { senderId: withId, receiverId: userId },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
  await prisma.chatMessage.updateMany({
    where: { senderId: withId, receiverId: userId, read: false },
    data: { read: true },
  });
  return NextResponse.json(messages);
}
