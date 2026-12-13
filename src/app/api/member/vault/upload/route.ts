import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

const vaultUploadLimiter = createSharedRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
  name: "vault-upload",
  failClosed: true,
});

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
  }

  const limited = await tooManyShared(vaultUploadLimiter, user.id);
  if (limited) return limited;

  const member = await prisma.member.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!member) {
    return NextResponse.json({ error: t(req, "api.noApplication") }, { status: 404 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: t(req, "api.fileRequired") }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    const mimeType = ext ? MIME_BY_EXT[ext] : undefined;
    if (!mimeType) {
      return NextResponse.json({ error: t(req, "api.unsupportedFormat") }, { status: 400 });
    }

    if (typeof file.size === "number" && file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    const base64Data = `data:${mimeType};base64,${buffer.toString("base64")}`;
    return NextResponse.json({ url: base64Data });
  } catch (error: unknown) {
    logger.error("API/member/vault/upload", "Upload error:", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}
