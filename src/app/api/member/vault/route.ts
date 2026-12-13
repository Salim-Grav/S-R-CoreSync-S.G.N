import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { analyzeDocument } from "@/lib/ai/chat";
import { logger } from "@/lib/logger";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";

const vaultAnalyzeLimiter = createSharedRateLimiter({
  maxRequests: 15,
  windowMs: 60_000,
  name: "vault-analyze",
  failClosed: true,
});

function isSafeVaultFileUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 8_000_000) return false;
  if (/^data:(image\/(?:jpeg|jpg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const member = await prisma.member.findUnique({
    where: { userId: user.id },
  });

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const documents = await prisma.memberDocument.findMany({
    where: { memberId: member.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ documents });
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const member = await prisma.member.findUnique({
    where: { userId: user.id },
  });

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "";
    const fileUrl = body?.fileUrl;
    const category = typeof body?.category === "string" ? body.category.trim().slice(0, 60) : null;
    const analyze = Boolean(body?.analyze);

    if (!title || !isSafeVaultFileUrl(fileUrl)) {
      return NextResponse.json({ error: "Invalid document title or fileUrl" }, { status: 400 });
    }

    let analysis: string | null = null;
    if (analyze) {
      const limited = await tooManyShared(vaultAnalyzeLimiter, user.id);
      if (limited) return limited;
      try {
        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        analysis = await analyzeDocument(fileUrl, locale);
      } catch (aiErr) {
        logger.error("API/member/vault", "AI Analysis error:", aiErr);
      }
    }

    const isPdf = fileUrl.includes(".pdf") || /^data:application\/pdf;/i.test(fileUrl);
    const doc = await prisma.memberDocument.create({
      data: {
        memberId: member.id,
        title,
        fileUrl,
        category,
        analysis,
        fileType: isPdf ? "pdf" : "image",
      },
    });

    return NextResponse.json({ document: doc });
  } catch (e: unknown) {
    logger.error("API/member/vault", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
