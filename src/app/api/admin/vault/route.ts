import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { toVaultDocumentMeta } from "@/lib/vault";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { logger } from "@/lib/logger";

/**
 * GET /api/admin/vault (S-02)
 * بيانات وصفية فقط لكل المستندات (بلا محتوى/ fileUrl) — المشرف يفتح المستند
 * عبر GET /api/admin/vault/[id]/file.
 */
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !isAdmin(session.user.role, session.user.roleLevel)) {
    return NextResponse.json({ error: tReq(req, 'api.unauthorized') }, { status: 401 });
  }

  try {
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
  } catch (error: any) {
    logger.error("API/admin/vault", "Vault API Error:", error);
    return NextResponse.json({ error: tReq(req, 'api.internalError') }, { status: 500 });
  }
}

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}
