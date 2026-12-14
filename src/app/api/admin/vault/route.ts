import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { toVaultDocumentMeta } from "@/lib/vault";

/**
 * GET /api/admin/vault (S-02)
 * بيانات وصفية فقط لكل المستندات (بلا محتوى/ fileUrl) — المشرف يفتح المستند
 * عبر GET /api/admin/vault/[id]/file.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any)?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const documents = await prisma.memberDocument.findMany({
    include: {
      member: {
        select: {
          id: true,
          nameAr: true,
          nameNl: true,
        },
      },
      blob: { select: { mimeType: true, byteSize: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    documents: documents.map((doc) => ({
      ...toVaultDocumentMeta(doc),
      member: doc.member,
    })),
  });
}
