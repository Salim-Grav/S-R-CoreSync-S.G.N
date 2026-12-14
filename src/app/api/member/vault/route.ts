import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { analyzeDocument } from "@/lib/ai/chat";
import { decryptBufferFromBytes } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import {
  hashVaultUploadToken,
  toVaultDocumentMeta,
  vaultRefForBlob,
} from "@/lib/vault";

const vaultAnalyzeLimiter = createSharedRateLimiter({
  maxRequests: 15,
  windowMs: 60_000,
  name: "vault-analyze",
  failClosed: true,
});

/**
 * GET /api/member/vault (S-02)
 * بيانات وصفية فقط: لا fileUrl ولا base64 ولا مرجع تخزين داخلي.
 * المحتوى يُجلب لمستند واحد عبر GET /api/member/vault/[id]/file.
 */
export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const member = await prisma.member.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const documents = await prisma.memberDocument.findMany({
    where: { memberId: member.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      category: true,
      analysis: true,
      status: true,
      fileType: true,
      // يُقرأ على الخادم فقط لتمييز المستندات القديمة؛ لا يُعاد في الاستجابة
      fileUrl: true,
      createdAt: true,
      updatedAt: true,
      blob: { select: { mimeType: true, byteSize: true } },
    },
  });

  return NextResponse.json({ documents: documents.map((doc) => toVaultDocumentMeta(doc)) });
}

/**
 * POST /api/member/vault (S-02)
 *
 * لا يقبل أي محتوى خام من العميل (data: URI أو رابط). يقبل فقط:
 *   { title, uploadToken, category?, analyze? }
 * حيث uploadToken صادر عن POST /api/member/vault/upload. يستهلك التوكن مرة واحدة،
 * ويربط الكتلة المشفّرة بالمستند (fileUrl = vault://<blobId>).
 */
export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const member = await prisma.member.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "";
    const category = typeof body?.category === "string" ? body.category.trim().slice(0, 60) : null;
    const analyze = Boolean(body?.analyze);
    const uploadToken = typeof body?.uploadToken === "string" ? body.uploadToken.trim() : "";

    // ❌ لا fileUrl / data: من العميل — فقط توكن رفع صادر عن الخادم
    if (!title || uploadToken.length < 20 || uploadToken.length > 200) {
      return NextResponse.json({ error: "Invalid document title or uploadToken" }, { status: 400 });
    }

    if (analyze) {
      const limited = await tooManyShared(vaultAnalyzeLimiter, user.id);
      if (limited) return limited;
    }

    const tokenHash = hashVaultUploadToken(uploadToken);
    const now = new Date();
    const blob = await prisma.vaultBlob.findFirst({
      where: {
        uploadTokenHash: tokenHash,
        memberId: member.id,
        documentId: null,
        uploadExpiresAt: { gte: now },
      },
    });
    if (!blob) {
      return NextResponse.json({ error: "Invalid or expired upload token" }, { status: 400 });
    }

    // استهلاك ذرّي للتوكن (مرة واحدة فقط) قبل أي تحليل أو إنشاء
    const claimed = await prisma.vaultBlob.updateMany({
      where: {
        id: blob.id,
        memberId: member.id,
        documentId: null,
        uploadTokenHash: tokenHash,
        uploadExpiresAt: { gte: now },
      },
      data: { uploadTokenHash: null, uploadExpiresAt: null },
    });
    if (claimed.count !== 1) {
      return NextResponse.json({ error: "Invalid or expired upload token" }, { status: 400 });
    }

    const isPdf = blob.mimeType === "application/pdf";
    let analysis: string | null = null;
    if (analyze && !isPdf && blob.mimeType.startsWith("image/")) {
      try {
        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        // التحليل يحتاج الصورة نفسها — تُفك على الخادم فقط ولا تُرسل للعميل
        const decrypted = decryptBufferFromBytes(blob.ciphertext);
        const dataUri = `data:${blob.mimeType};base64,${decrypted.toString("base64")}`;
        analysis = await analyzeDocument(dataUri, locale);
      } catch (aiErr) {
        logger.error("API/member/vault", "AI Analysis error:", aiErr);
      }
    }

    type VaultDocRow = {
      id: string;
      title: string;
      category: string | null;
      analysis: string | null;
      status: string;
      fileType: string | null;
      fileUrl: string;
      createdAt: Date;
      updatedAt: Date;
    };
    let doc: VaultDocRow | undefined;
    try {
      doc = (await prisma.memberDocument.create({
        data: {
          memberId: member.id,
          title,
          fileUrl: vaultRefForBlob(blob.id),
          category,
          analysis,
          fileType: isPdf ? "pdf" : "image",
        },
      })) as unknown as VaultDocRow;
      await prisma.vaultBlob.update({
        where: { id: blob.id },
        data: { documentId: doc.id },
      });
    } catch (writeErr) {
      // تنظيف أي كتابة جزئية حتى لا يبقى مستند بلا محتوى أو كتلة يتيمة
      if (doc?.id) {
        await prisma.memberDocument.delete({ where: { id: doc.id } }).catch(() => {});
      }
      await prisma.vaultBlob
        .deleteMany({ where: { id: blob.id, documentId: null } })
        .catch(() => {});
      throw writeErr;
    }
    if (!doc) {
      throw new Error("Document creation returned no row");
    }

    return NextResponse.json({
      document: toVaultDocumentMeta({
        ...doc,
        blob: { mimeType: blob.mimeType, byteSize: blob.byteSize },
      }),
    });
  } catch (e: unknown) {
    logger.error("API/member/vault", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
