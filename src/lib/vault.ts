import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { decryptBufferFromBytes } from "@/lib/crypto";

/**
 * خزنة المستندات المشفّرة (S-02)
 *
 * المسار:
 *   1) POST /api/member/vault/upload  → يشفّر الملف فورًا (AES-256-GCM) ويخزّنه في
 *      VaultBlob بحالة staging، ويعيد توكن رفع عشوائيًا (يُخزَّن هاشه فقط، صلاحية 15 دقيقة).
 *   2) POST /api/member/vault         → يستهلك التوكن مرة واحدة، يربط الكتلة بمستند
 *      MemberDocument (fileUrl = vault://<blobId> مرجع قصير بلا محتوى).
 *   3) GET  /api/member/vault         → بيانات وصفية فقط (بلا fileUrl ولا محتوى).
 *   4) GET  /api/member/vault/[id]/file (وللمشرف /api/admin/vault/[id]/file)
 *      → يفك التشفير على الخادم ويقدّم البايتات لمالك المستند فقط.
 */

/** صلاحية توكن الرفع المعلّق (staging) */
export const VAULT_UPLOAD_TTL_MS = 15 * 60_000;
/** الحد الأقصى لحجم الملف الواحد (بعد التشفير لا يزيد إلا بـ 29 بايت ترويسة) */
export const VAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** بادئة مرجع التخزين الداخلي — لا تكشف أي محتوى */
export const VAULT_REF_PREFIX = "vault://";

export const VAULT_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
};

export const VAULT_EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const LEGACY_DATA_URI_RE = /^data:(image\/(?:jpeg|jpg|png|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i;
const MAX_LEGACY_DATA_URI_CHARS = 8_000_000;

/** يحدّد نوع MIME من امتداد اسم الملف — الأنواع المسموحة فقط، وإلا null */
export function vaultMimeFromFilename(name: string): { ext: string; mimeType: string } | null {
  const ext = String(name || "").split(".").pop()?.toLowerCase() || "";
  const mimeType = VAULT_MIME_BY_EXT[ext];
  return mimeType ? { ext, mimeType } : null;
}

/** توكن رفع عشوائي 256-بت (base64url) */
export function createVaultUploadToken(): string {
  return randomBytes(32).toString("base64url");
}

/** هاش التوكن — لا يُخزَّن التوكن الخام في القاعدة أبدًا */
export function hashVaultUploadToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function vaultRefForBlob(blobId: string): string {
  return `${VAULT_REF_PREFIX}${blobId}`;
}

export function isVaultRef(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(VAULT_REF_PREFIX);
}

function normalizeLegacyMime(mime: string): string {
  const lower = mime.toLowerCase();
  return lower === "image/jpg" ? "image/jpeg" : lower;
}

/** هل القيمة data: URI قديمة من الأنواع المسموحة؟ (فحص نصي بلا فك base64) */
export function isLegacyVaultDataUri(raw: unknown): boolean {
  return typeof raw === "string" && raw.length <= MAX_LEGACY_DATA_URI_CHARS && LEGACY_DATA_URI_RE.test(raw.trim());
}

/** يفك data: URI قديمة (غير المشفّرة) — للتوافق المؤقت قبل ترحيل المستندات القديمة */
export function parseLegacyVaultDataUri(raw: unknown): { mimeType: string; buffer: Buffer } | null {
  if (typeof raw !== "string" || raw.length > MAX_LEGACY_DATA_URI_CHARS) return null;
  const match = LEGACY_DATA_URI_RE.exec(raw.trim());
  if (!match) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > VAULT_MAX_UPLOAD_BYTES) return null;
  return { mimeType: normalizeLegacyMime(match[1]), buffer };
}

/**
 * هل هي رابط https خارجي قديم مخزَّن في fileUrl؟ (لم تُمنع قديمًا)
 */
export function isLegacyExternalVaultUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function mimeTypeFromLegacyDataUri(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_LEGACY_DATA_URI_CHARS) return null;
  const match = LEGACY_DATA_URI_RE.exec(raw.trim());
  return match ? normalizeLegacyMime(match[1]) : null;
}

function mimeTypeFromUrl(raw: string): string | null {
  try {
    const pathname = new URL(raw).pathname;
    return vaultMimeFromFilename(pathname)?.mimeType ?? null;
  } catch {
    return null;
  }
}

export type VaultBlobMeta = { mimeType: string; byteSize: number };

export type VaultDocumentLike = {
  id: string;
  title: string;
  category?: string | null;
  analysis?: string | null;
  status?: string | null;
  fileType?: string | null;
  fileUrl?: string | null;
  createdAt: Date | string;
  updatedAt?: Date | string | null;
  blob?: VaultBlobMeta | null;
};

export type VaultDocumentMeta = {
  id: string;
  title: string;
  category: string | null;
  analysis: string | null;
  status: string | null;
  fileType: string | null;
  createdAt: Date | string;
  updatedAt: Date | string | null;
  /** يوجد ملف يمكن جلبه من نقطة الملف (المحتوى نفسه لا يُعاد هنا أبدًا) */
  hasFile: boolean;
  mimeType: string | null;
  byteSize: number | null;
  /** مستند قديم لم يُرحَّل بعد إلى VaultBlob المشفّر */
  legacy: boolean;
};

/**
 * يحوّل صف MemberDocument إلى بيانات وصفية آمنة للإرسال للواجهة:
 * بلا fileUrl وبلا base64 وبلا مرجع التخزين الداخلي.
 */
export function toVaultDocumentMeta(doc: VaultDocumentLike): VaultDocumentMeta {
  const legacy = isLegacyVaultDataUri(doc.fileUrl);
  const external = !legacy && isLegacyExternalVaultUrl(doc.fileUrl);
  const blob = doc.blob ?? null;
  const mimeType =
    blob?.mimeType ||
    (legacy ? mimeTypeFromLegacyDataUri(doc.fileUrl) : null) ||
    (external && doc.fileUrl ? mimeTypeFromUrl(doc.fileUrl) : null);
  return {
    id: doc.id,
    title: doc.title,
    category: doc.category ?? null,
    analysis: doc.analysis ?? null,
    status: doc.status ?? null,
    fileType: doc.fileType ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt ?? null,
    hasFile: Boolean(blob || legacy || external),
    mimeType,
    byteSize: blob?.byteSize ?? null,
    legacy,
  };
}

export type VaultStoredDocument = {
  id: string;
  title: string;
  fileUrl?: string | null;
  blob?: { ciphertext: Uint8Array | Buffer; mimeType: string } | null;
};

export type VaultFileContent =
  | { kind: "bytes"; buffer: Buffer; mimeType: string }
  | { kind: "redirect"; url: string }
  | { kind: "missing" };

/**
 * يعيد محتوى الملف المفكوك لمستند خزنة:
 *  - كتلة مشفّرة (المسار الحالي) → فك AES-256-GCM
 *  - data: URI قديمة → فك base64 (توافق مؤقت حتى انتهاء الترحيل)
 *  - رابط https خارجي قديم → تحويل
 */
export function readVaultFileContent(doc: VaultStoredDocument): VaultFileContent {
  if (doc.blob?.ciphertext && doc.blob.ciphertext.length > 0) {
    return {
      kind: "bytes",
      buffer: decryptBufferFromBytes(doc.blob.ciphertext),
      mimeType: doc.blob.mimeType || "application/octet-stream",
    };
  }
  const legacy = parseLegacyVaultDataUri(doc.fileUrl);
  if (legacy) return { kind: "bytes", buffer: legacy.buffer, mimeType: legacy.mimeType };
  if (isLegacyExternalVaultUrl(doc.fileUrl)) return { kind: "redirect", url: doc.fileUrl.trim() };
  return { kind: "missing" };
}

function sanitizeAsciiFilename(title: string, ext: string): string {
  const base =
    String(title || "")
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/["\\/:*?<>|\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "document";
  return `${base}.${ext}`;
}

/** يبني استجابة ملف الخزنة برؤوس آمنة (نوع ثابت + nosniff + بلا تخزين مؤقت) */
export function buildVaultFileResponse(opts: {
  id: string;
  title: string;
  mimeType: string;
  buffer: Buffer;
}): NextResponse {
  const { title, mimeType, buffer } = opts;
  const ext = VAULT_EXT_BY_MIME[mimeType] || "bin";
  const asciiName = sanitizeAsciiFilename(title, ext);
  const rawName = `${String(title || "document").replace(/[\r\n"\\/]+/g, " ").trim().slice(0, 80) || "document"}.${ext}`;
  const utf8Name = encodeURIComponent(rawName).replace(/['()*!]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(buffer.length),
      "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${utf8Name}`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
