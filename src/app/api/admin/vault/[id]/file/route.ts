import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin } from "@/lib/auth-helpers";
import { logger } from "@/lib/logger";
import { buildVaultFileResponse, readVaultFileContent } from "@/lib/vault";
import { getApiMessage } from "@/lib/api-messages";

/**
 * GET /api/admin/vault/[id]/file (S-02)
 * يفكّ تشفير المستند ويعرضه للمشرف فقط (للتحقق من الوثائق).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
    return NextResponse.json({ error: getApiMessage("ar", "api.unauthorized") }, { status: session?.user ? 403 : 401 });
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
      return NextResponse.json({ error: getApiMessage("ar", "api.notFound") }, { status: 404 });
    }

    const content = readVaultFileContent(doc);
    if (content.kind === "redirect") {
      return NextResponse.redirect(content.url, 302);
    }
    if (content.kind === "missing") {
      return NextResponse.json({ error: getApiMessage("ar", "api.notFound") }, { status: 404 });
    }

    return buildVaultFileResponse({
      id: doc.id,
      title: doc.title,
      mimeType: content.mimeType,
      buffer: content.buffer,
    });
  } catch (e: unknown) {
    logger.error("API/admin/vault/[id]/file", "Read error:", e);
    return NextResponse.json({ error: getApiMessage("ar", "api.internalError") }, { status: 500 });
  }
}
