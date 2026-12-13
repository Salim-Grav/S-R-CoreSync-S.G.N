import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { unlink } from "fs/promises";
import path from "path";
import { getApiMessage } from "@/lib/api-messages";
import { logger } from "@/lib/logger";

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
  }
  const member = await prisma.member.findUnique({ where: { userId: user.id } });
  if (!member) {
    return NextResponse.json({ error: t(req, "api.noApplication") }, { status: 404 });
  }
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: t(req, "api.fileRequired") }, { status: 400 });

    const ext = file.name.split(".").pop()?.toLowerCase();
    const mimeType = ext ? MIME_BY_EXT[ext] : undefined;
    if (!mimeType) {
      return NextResponse.json({ error: t(req, "api.unsupportedFormat") }, { status: 400 });
    }

    if (typeof file.size === "number" && file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    const url = `data:${mimeType};base64,${buffer.toString("base64")}`;

    await prisma.member.update({ where: { id: member.id }, data: { avatar: url } });
    return NextResponse.json({ url });
  } catch (error: unknown) {
    logger.error("API/member/avatar", "Avatar upload error:", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
  }
  const member = await prisma.member.findUnique({ where: { userId: user.id } });
  if (!member?.avatar) {
    return NextResponse.json({ error: t(req, "api.noImage") }, { status: 404 });
  }
  try {
    if (member.avatar.startsWith("/uploads/")) {
      const base = path.join(process.cwd(), "public", "uploads");
      const filePath = path.resolve(process.cwd(), "public", member.avatar.replace(/^\/+/, ""));
      if (filePath.startsWith(base + path.sep)) {
        await unlink(filePath).catch(() => {});
      }
    }
    await prisma.member.update({ where: { id: member.id }, data: { avatar: null } });
    return NextResponse.json({ message: t(req, "api.imageDeleted") });
  } catch {
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}
