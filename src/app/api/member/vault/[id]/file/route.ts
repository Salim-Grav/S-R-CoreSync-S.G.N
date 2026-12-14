import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { logger } from "@/lib/logger";
import { buildVaultFileResponse, readVaultFileContent } from "@/lib/vault";

/**
 * GET /api/member/vault/[id]/file (S-02)
 *
 * النقطة الوحيدة التي تُعيد محتوى المستند — تُفكّ على الخادم وتُقدَّم لمالك المستند فقط.
 * المصادقة: جلسة الويب (كوكي) أو Bearer توكن الجوال. عضو آخر يحصل على 404 (لا نكشف الوجود).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const member = await prisma.member.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const doc = await prisma.memberDocument.findFirst({
      where: { id, memberId: member.id },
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
    logger.error("API/member/vault/[id]/file", "Read error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
