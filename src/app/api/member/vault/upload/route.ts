import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getApiMessage } from "@/lib/api-messages";
import { encryptBufferToBytes } from "@/lib/crypto";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";
import {
  VAULT_MAX_UPLOAD_BYTES,
  VAULT_UPLOAD_TTL_MS,
  createVaultUploadToken,
  hashVaultUploadToken,
  vaultMimeFromFilename,
} from "@/lib/vault";

const vaultUploadLimiter = createSharedRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
  name: "vault-upload",
  failClosed: true,
});

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

/**
 * POST /api/member/vault/upload (S-02)
 *
 * يشغّل الملف ويشفّره فورًا (AES-256-GCM عبر ENCRYPTION_SECRET) ثم يخزّنه في VaultBlob
 * بحالة staging — لا يُعاد أي محتوى ولا data: URI للعميل. الاستجابة تحمل توكن رفع
 * عشوائيًا (يُخزَّن هاشه فقط في القاعدة، صلاحية 15 دقيقة) يُستخدم مرة واحدة في
 * POST /api/member/vault لحفظ المستند.
 */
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

    const detected = vaultMimeFromFilename(file.name || "");
    if (!detected) {
      return NextResponse.json({ error: t(req, "api.unsupportedFormat") }, { status: 400 });
    }

    if (typeof file.size === "number" && file.size > VAULT_MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0) {
      return NextResponse.json({ error: t(req, "api.fileRequired") }, { status: 400 });
    }
    if (buffer.length > VAULT_MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: t(req, "api.fileTooLarge") }, { status: 413 });
    }

    // 🔐 التشفير قبل أي كتابة في القاعدة: لا يُخزَّن أي جزء من الملف خامًا
    const ciphertext = encryptBufferToBytes(buffer);
    const uploadToken = createVaultUploadToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + VAULT_UPLOAD_TTL_MS);

    // تنظيف الرفعات المعلّقة المنتهية/اليتيمة (أفضل جهد، لا يُفشل الطلب)
    await prisma.vaultBlob
      .deleteMany({
        where: {
          documentId: null,
          OR: [{ uploadExpiresAt: { lt: now } }, { uploadTokenHash: null }],
        },
      })
      .catch(() => {});

    await prisma.vaultBlob.create({
      data: {
        memberId: member.id,
        ciphertext: new Uint8Array(ciphertext),
        mimeType: detected.mimeType,
        byteSize: buffer.length,
        uploadTokenHash: hashVaultUploadToken(uploadToken),
        uploadExpiresAt: expiresAt,
      },
    });

    return NextResponse.json({
      uploadToken,
      expiresAt: expiresAt.toISOString(),
      expiresIn: Math.floor(VAULT_UPLOAD_TTL_MS / 1000),
      mimeType: detected.mimeType,
      size: buffer.length,
    });
  } catch (error: unknown) {
    logger.error("API/member/vault/upload", "Upload error:", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}
