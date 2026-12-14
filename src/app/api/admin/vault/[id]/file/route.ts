import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { buildVaultFileResponse, readVaultFileContent } from "@/lib/vault";

/**
 * GET /api/admin/vault/[id]/file (S-02)
 * يفكّ تشفير المستند ويعرضه للمشرف فقط (للتحقق من الوثائق).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any)?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const doc = await prisma.memberDocument.findFirst({
      where: { id },
      select: {
        id: true,
        title: true,
        fileUrl: true,
        blob: { select: { ciphertext: true, mimeType: true } },
      },
    });
    if (!doc) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const content = readVaultFileContent(doc);
    if (content.kind === "redirect") {
      return NextResponse.redirect(content.url, 302);
    }
    if (content.kind === "missing") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return buildVaultFileResponse({
      id: doc.id,
      title: doc.title,
      mimeType: content.mimeType,
      buffer: content.buffer,
    });
  } catch (e: unknown) {
    logger.error("API/admin/vault/[id]/file", "Read error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
