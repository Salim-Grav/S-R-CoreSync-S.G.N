import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * اختبارات S-02: خزنة مستندات مشفّرة
 * - الرفع يشفّر الملف ويخزّنه في VaultBlob (staging) ويعيد توكن رفع فقط.
 * - POST /api/member/vault يستهلك التوكن مرة واحدة ويرفض أي data:/fileUrl خام.
 * - GET /api/member/vault يعيد بيانات وصفية فقط (بلا محتوى أو base64 أو مرجع داخلي).
 * - نقطة الملف تفك التشفير للمالك فقط؛ عضو آخر 404؛ المشرف له نقطته.
 */

const { prismaMock, getSessionUserMock, getServerSessionMock, analyzeDocumentMock } = vi.hoisted(() => ({
  prismaMock: {
    member: { findUnique: vi.fn() },
    memberDocument: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    vaultBlob: {
      create: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    user: { findUnique: vi.fn() },
  },
  getSessionUserMock: vi.fn(),
  getServerSessionMock: vi.fn(),
  analyzeDocumentMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/mobile-auth", () => ({ getSessionUser: getSessionUserMock }));
vi.mock("@/lib/ai/chat", () => ({ analyzeDocument: analyzeDocumentMock }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("next-auth", () => ({ getServerSession: getServerSessionMock, default: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

import { GET as vaultGET, POST as vaultPOST } from "@/app/api/member/vault/route";
import { POST as vaultUploadPOST } from "@/app/api/member/vault/upload/route";
import { GET as vaultFileGET } from "@/app/api/member/vault/[id]/file/route";
import { GET as adminVaultGET } from "@/app/api/admin/vault/route";
import { GET as adminVaultFileGET } from "@/app/api/admin/vault/[id]/file/route";
import { encryptBufferToBytes, decryptBufferFromBytes } from "../crypto";
import {
  buildVaultFileResponse,
  createVaultUploadToken,
  hashVaultUploadToken,
  isLegacyVaultDataUri,
  parseLegacyVaultDataUri,
  readVaultFileContent,
  toVaultDocumentMeta,
  vaultMimeFromFilename,
  vaultRefForBlob,
  VAULT_UPLOAD_TTL_MS,
} from "../vault";

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const PDF_BYTES = Buffer.from("%PDF-1.4 fake contract bytes", "utf8");
const UPLOAD_TOKEN = "U".repeat(43);
const TOKEN_HASH = hashVaultUploadToken(UPLOAD_TOKEN);

function stagedBlob(overrides: Record<string, unknown> = {}) {
  return {
    id: "blob-1",
    memberId: "m-1",
    documentId: null,
    mimeType: "image/png",
    byteSize: PNG_BYTES.length,
    ciphertext: new Uint8Array(encryptBufferToBytes(PNG_BYTES)),
    uploadTokenHash: TOKEN_HASH,
    uploadExpiresAt: new Date(Date.now() + 10 * 60_000),
    ...overrides,
  };
}

function uploadRequest(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return new Request("http://localhost/api/member/vault/upload", { method: "POST", body: fd });
}

function jsonPost(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getSessionUserMock.mockResolvedValue({ id: "u-1", role: "member" });
  getServerSessionMock.mockResolvedValue(null);
  prismaMock.member.findUnique.mockResolvedValue({ id: "m-1" });
  prismaMock.vaultBlob.create.mockImplementation(async ({ data }: any) => ({ id: "blob-1", ...data }));
  prismaMock.vaultBlob.findFirst.mockResolvedValue(null);
  prismaMock.vaultBlob.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.vaultBlob.update.mockResolvedValue({});
  prismaMock.vaultBlob.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.memberDocument.findMany.mockResolvedValue([]);
  prismaMock.memberDocument.findFirst.mockResolvedValue(null);
  prismaMock.memberDocument.delete.mockResolvedValue({});
  prismaMock.memberDocument.create.mockImplementation(async ({ data }: any) => ({
    id: "doc-1",
    status: "pending",
    createdAt: new Date("2026-12-14T10:00:00.000Z"),
    updatedAt: new Date("2026-12-14T10:00:00.000Z"),
    ...data,
  }));
  analyzeDocumentMock.mockResolvedValue("ملخص تجريبي للخطاب");
});

// ───────────────────────────── أدوات التشفير والخزنة ─────────────────────────────

describe("crypto — الغلاف الثنائي لمستندات الخزنة", () => {
  it("يشفّر ويفك تشفير بايتات ثنائية ونصًا عربيًا (round-trip)", () => {
    const arabic = Buffer.from("وثيقة هوية سرية — ١٢٣٤", "utf8");
    for (const original of [PNG_BYTES, arabic, Buffer.alloc(0)]) {
      const encrypted = encryptBufferToBytes(original);
      expect(encrypted.length).toBeGreaterThanOrEqual(29);
      expect(encrypted[0]).toBe(1); // نسخة الغلاف
      expect(decryptBufferFromBytes(encrypted).equals(original)).toBe(true);
    }
  });

  it("يولّد IV عشوائيًا (ناتج مختلف لكل مرة) ولا يحتوي النص الأصلي", () => {
    const a = encryptBufferToBytes(PNG_BYTES);
    const b = encryptBufferToBytes(PNG_BYTES);
    expect(a.equals(b)).toBe(false);
    expect(a.subarray(29).includes(PNG_BYTES)).toBe(false);
  });

  it("يكشف العبث بالحمولة أو الترويسة", () => {
    const encrypted = encryptBufferToBytes(PDF_BYTES);
    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] ^= 0x01;
    expect(() => decryptBufferFromBytes(tampered)).toThrow();

    const badVersion = Buffer.from(encrypted);
    badVersion[0] = 9;
    expect(() => decryptBufferFromBytes(badVersion)).toThrow(/version/i);

    expect(() => decryptBufferFromBytes(Buffer.from([1, 2, 3]))).toThrow();
  });
});

describe("vault — أدوات مساعدة", () => {
  it("vaultMimeFromFilename يقبل الأنواع المسموحة فقط", () => {
    expect(vaultMimeFromFilename("scan.PDF")).toEqual({ ext: "pdf", mimeType: "application/pdf" });
    expect(vaultMimeFromFilename("photo.JPEG")).toEqual({ ext: "jpeg", mimeType: "image/jpeg" });
    expect(vaultMimeFromFilename("id.png")?.mimeType).toBe("image/png");
    expect(vaultMimeFromFilename("notes.txt")).toBeNull();
    expect(vaultMimeFromFilename("noext")).toBeNull();
    expect(vaultMimeFromFilename("")).toBeNull();
  });

  it("توكن الرفع عشوائي وطويل، ويُخزَّن هاشه فقط", () => {
    const t1 = createVaultUploadToken();
    const t2 = createVaultUploadToken();
    expect(t1.length).toBeGreaterThanOrEqual(43);
    expect(t1).not.toBe(t2);
    const h = hashVaultUploadToken(t1);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashVaultUploadToken(t1)).toBe(h);
    expect(h).not.toContain(t1);
    expect(vaultRefForBlob("blob-1")).toBe("vault://blob-1");
  });

  it("يميّز data: URI القديمة عن غيرها ويفكّها للتوافق المؤقت", () => {
    const legacy = `data:image/jpeg;base64,${PNG_BYTES.toString("base64")}`;
    expect(isLegacyVaultDataUri(legacy)).toBe(true);
    expect(isLegacyVaultDataUri(`data:application/pdf;base64,${PDF_BYTES.toString("base64")}`)).toBe(true);
    expect(isLegacyVaultDataUri("data:text/html;base64,PHNjcmlwdD4=")).toBe(false);
    expect(isLegacyVaultDataUri("javascript:alert(1)")).toBe(false);
    expect(isLegacyVaultDataUri("https://example.com/a.png")).toBe(false);
    expect(isLegacyVaultDataUri("vault://blob-1")).toBe(false);

    const parsed = parseLegacyVaultDataUri(legacy);
    expect(parsed?.mimeType).toBe("image/jpeg");
    expect(parsed?.buffer.equals(PNG_BYTES)).toBe(true);
    expect(parseLegacyVaultDataUri("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
  });

  it("toVaultDocumentMeta لا يُخرج أبدًا fileUrl ولا محتوى", () => {
    const meta = toVaultDocumentMeta({
      id: "d1",
      title: "بطاقة",
      category: "id",
      analysis: "تحليل",
      status: "pending",
      fileType: "image",
      fileUrl: "vault://blob-1",
      createdAt: new Date("2026-12-14T10:00:00.000Z"),
      updatedAt: new Date("2026-12-14T10:05:00.000Z"),
      blob: { mimeType: "image/png", byteSize: 1234 },
    });
    expect(meta).toMatchObject({
      id: "d1",
      hasFile: true,
      mimeType: "image/png",
      byteSize: 1234,
      legacy: false,
    });
    expect("fileUrl" in meta).toBe(false);
    expect(JSON.stringify(meta)).not.toContain("vault://");

    const legacyMeta = toVaultDocumentMeta({
      id: "d2",
      title: "قديم",
      fileUrl: `data:image/png;base64,${PNG_BYTES.toString("base64")}`,
      createdAt: new Date("2026-12-14T10:00:00.000Z"),
      blob: null,
    });
    expect(legacyMeta).toMatchObject({ hasFile: true, legacy: true, mimeType: "image/png" });
    expect(JSON.stringify(legacyMeta)).not.toContain("data:");
    expect(JSON.stringify(legacyMeta)).not.toContain("base64");

    const externalMeta = toVaultDocumentMeta({
      id: "d3",
      title: "خارجي",
      fileUrl: "https://example.blob.vercel-storage.com/scan.pdf",
      createdAt: new Date("2026-12-14T10:00:00.000Z"),
      blob: null,
    });
    expect(externalMeta).toMatchObject({ hasFile: true, legacy: false, mimeType: "application/pdf" });
    expect(JSON.stringify(externalMeta)).not.toContain("https://");

    const emptyMeta = toVaultDocumentMeta({
      id: "d4",
      title: "بلا ملف",
      fileUrl: "vault://blob-missing",
      createdAt: new Date("2026-12-14T10:00:00.000Z"),
      blob: null,
    });
    expect(emptyMeta.hasFile).toBe(false);
  });

  it("readVaultFileContent يفك المشفّر ويعيد التوجيه للخارجي وmissing لغيره", () => {
    const ciphertext = encryptBufferToBytes(PNG_BYTES);
    const fromBlob = readVaultFileContent({
      id: "d1",
      title: "x",
      fileUrl: "vault://blob-1",
      blob: { ciphertext, mimeType: "image/png" },
    });
    expect(fromBlob.kind).toBe("bytes");
    if (fromBlob.kind === "bytes") {
      expect(fromBlob.mimeType).toBe("image/png");
      expect(fromBlob.buffer.equals(PNG_BYTES)).toBe(true);
    }

    const legacy = readVaultFileContent({
      id: "d2",
      title: "x",
      fileUrl: `data:image/png;base64,${PNG_BYTES.toString("base64")}`,
      blob: null,
    });
    expect(legacy.kind).toBe("bytes");

    const external = readVaultFileContent({
      id: "d3",
      title: "x",
      fileUrl: "https://example.blob.vercel-storage.com/a.pdf",
      blob: null,
    });
    expect(external).toEqual({ kind: "redirect", url: "https://example.blob.vercel-storage.com/a.pdf" });

    const missing = readVaultFileContent({ id: "d4", title: "x", fileUrl: "vault://blob-x", blob: null });
    expect(missing).toEqual({ kind: "missing" });
  });

  it("buildVaultFileResponse يضبط رؤوس الأمان ويحافظ على البايتات", async () => {
    const res = buildVaultFileResponse({
      id: "d1",
      title: 'بطاقة "هوية"\n',
      mimeType: "image/png",
      buffer: PNG_BYTES,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("content-disposition")).toContain("inline;");
    expect(res.headers.get("content-disposition")).toContain('filename="document.png"');
    expect(res.headers.get("content-disposition")).toContain("filename*=UTF-8''");
    expect(res.headers.get("content-length")).toBe(String(PNG_BYTES.length));
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG_BYTES)).toBe(true);
  });
});

// ───────────────────────────── POST /api/member/vault/upload ─────────────────────────────

describe("POST /api/member/vault/upload — التشفير قبل التخزين", () => {
  it("يرفض غير المسجّل (401) ومن لا عضوية له (404)", async () => {
    getSessionUserMock.mockResolvedValueOnce(null);
    expect((await vaultUploadPOST(uploadRequest(new File([PNG_BYTES], "id.png")))).status).toBe(401);

    prismaMock.member.findUnique.mockResolvedValueOnce(null);
    expect((await vaultUploadPOST(uploadRequest(new File([PNG_BYTES], "id.png")))).status).toBe(404);
  });

  it("يشفّر الصورة ويخزّنها staging ويعيد توكن رفع فقط (بلا url أو data:)", async () => {
    const res = await vaultUploadPOST(uploadRequest(new File([PNG_BYTES], "id-card.png", { type: "image/png" })));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(typeof json.uploadToken).toBe("string");
    expect(json.uploadToken.length).toBeGreaterThanOrEqual(43);
    expect(json.mimeType).toBe("image/png");
    expect(json.size).toBe(PNG_BYTES.length);
    expect(json.url).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain("data:");
    expect(JSON.stringify(json)).not.toContain(PNG_BYTES.toString("base64"));

    const data = prismaMock.vaultBlob.create.mock.calls[0][0].data;
    expect(data.memberId).toBe("m-1");
    expect(data.mimeType).toBe("image/png");
    expect(data.byteSize).toBe(PNG_BYTES.length);
    expect(data.documentId).toBeUndefined();
    expect(data.uploadTokenHash).toBe(hashVaultUploadToken(json.uploadToken));
    expect(data.uploadTokenHash).not.toContain(json.uploadToken);
    expect(data.uploadExpiresAt).toBeInstanceOf(Date);
    const ttl = data.uploadExpiresAt.getTime() - Date.now();
    expect(ttl).toBeGreaterThan(VAULT_UPLOAD_TTL_MS - 10_000);
    expect(ttl).toBeLessThanOrEqual(VAULT_UPLOAD_TTL_MS + 5_000);

    // ما خُزِّن مشفّر فعلًا: لا يُفك إلا بالمفتاح ولا يحتوي النص الخام
    const stored = Buffer.from(data.ciphertext);
    expect(stored.equals(PNG_BYTES)).toBe(false);
    expect(stored.includes(PNG_BYTES)).toBe(false);
    expect(stored.toString("base64")).not.toContain(PNG_BYTES.toString("base64"));
    expect(decryptBufferFromBytes(data.ciphertext).equals(PNG_BYTES)).toBe(true);

    // ينظّف الرفعات المنتهية ولم يُنشئ مستندًا بعد
    expect(prismaMock.vaultBlob.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ documentId: null }) })
    );
    expect(prismaMock.memberDocument.create).not.toHaveBeenCalled();
  });

  it("يقبل PDF ويخزّنه بنوع application/pdf", async () => {
    const res = await vaultUploadPOST(uploadRequest(new File([PDF_BYTES], "letter.pdf", { type: "application/pdf" })));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.mimeType).toBe("application/pdf");
    const data = prismaMock.vaultBlob.create.mock.calls[0][0].data;
    expect(data.mimeType).toBe("application/pdf");
    expect(decryptBufferFromBytes(data.ciphertext).equals(PDF_BYTES)).toBe(true);
  });

  it("يرفض الصيغ غير المدعومة (400) والملفات الأكبر من 5MB (413)", async () => {
    const bad = await vaultUploadPOST(uploadRequest(new File([Buffer.from("hello")], "note.txt", { type: "text/plain" })));
    expect(bad.status).toBe(400);
    expect(prismaMock.vaultBlob.create).not.toHaveBeenCalled();

    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 1);
    const tooBig = await vaultUploadPOST(uploadRequest(new File([big], "huge.png", { type: "image/png" })));
    expect(tooBig.status).toBe(413);
    expect(prismaMock.vaultBlob.create).not.toHaveBeenCalled();
  });
});

// ───────────────────────────── POST /api/member/vault ─────────────────────────────

describe("POST /api/member/vault — حفظ المستند بتوكن الرفع فقط", () => {
  it("يرفض أي fileUrl/data: خام من العميل بلا uploadToken", async () => {
    const res = await vaultPOST(
      jsonPost("/api/member/vault", {
        title: "doc",
        fileUrl: `data:image/png;base64,${PNG_BYTES.toString("base64")}`,
      })
    );
    expect(res.status).toBe(400);
    expect(prismaMock.vaultBlob.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.memberDocument.create).not.toHaveBeenCalled();

    const res2 = await vaultPOST(jsonPost("/api/member/vault", { title: "doc", uploadToken: "short" }));
    expect(res2.status).toBe(400);
  });

  it("يرفض توكنًا غير معروف أو منتهيًا (400) بلا إنشاء", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(null);
    const res = await vaultPOST(jsonPost("/api/member/vault", { title: "شهادة", uploadToken: UPLOAD_TOKEN }));
    expect(res.status).toBe(400);
    expect(prismaMock.vaultBlob.findFirst).toHaveBeenCalledWith({
      where: {
        uploadTokenHash: TOKEN_HASH,
        memberId: "m-1",
        documentId: null,
        uploadExpiresAt: { gte: expect.any(Date) },
      },
    });
    expect(prismaMock.vaultBlob.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.memberDocument.create).not.toHaveBeenCalled();
  });

  it("بنجاح: يستهلك التوكن مرة واحدة، يربط الكتلة، ويعيد بيانات وصفية بلا محتوى", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(stagedBlob());

    const res = await vaultPOST(
      jsonPost("/api/member/vault", { title: "شهادة ميلاد", uploadToken: UPLOAD_TOKEN, category: "letter" })
    );
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(prismaMock.vaultBlob.updateMany).toHaveBeenCalledWith({
      where: {
        id: "blob-1",
        memberId: "m-1",
        documentId: null,
        uploadTokenHash: TOKEN_HASH,
        uploadExpiresAt: { gte: expect.any(Date) },
      },
      data: { uploadTokenHash: null, uploadExpiresAt: null },
    });

    const createData = prismaMock.memberDocument.create.mock.calls[0][0].data;
    expect(createData).toEqual({
      memberId: "m-1",
      title: "شهادة ميلاد",
      fileUrl: "vault://blob-1",
      category: "letter",
      analysis: null,
      fileType: "image",
    });
    expect(JSON.stringify(createData)).not.toContain("data:image");
    expect(JSON.stringify(createData)).not.toContain(PNG_BYTES.toString("base64"));

    expect(prismaMock.vaultBlob.update).toHaveBeenCalledWith({
      where: { id: "blob-1" },
      data: { documentId: "doc-1" },
    });

    expect(json.document).toMatchObject({
      id: "doc-1",
      title: "شهادة ميلاد",
      hasFile: true,
      mimeType: "image/png",
      byteSize: PNG_BYTES.length,
    });
    expect(json.document.fileUrl).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain("vault://");
    expect(JSON.stringify(json)).not.toContain("data:image");
    expect(analyzeDocumentMock).not.toHaveBeenCalled();
  });

  it("سباق/إعادة استخدام التوكن: updateMany يعيد count=0 → 400 بلا إنشاء", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(stagedBlob());
    prismaMock.vaultBlob.updateMany.mockResolvedValue({ count: 0 });

    const res = await vaultPOST(jsonPost("/api/member/vault", { title: "شهادة", uploadToken: UPLOAD_TOKEN }));
    expect(res.status).toBe(400);
    expect(prismaMock.memberDocument.create).not.toHaveBeenCalled();
    expect(prismaMock.vaultBlob.update).not.toHaveBeenCalled();
  });

  it("مع analyze: يفك الصورة على الخادم ويمرّرها للتحليل كـ data URI ثم يخزّن التحليل", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(stagedBlob());

    const res = await vaultPOST(
      jsonPost("/api/member/vault", { title: "خطاب", uploadToken: UPLOAD_TOKEN, analyze: true })
    );
    expect(res.status).toBe(200);
    expect(analyzeDocumentMock).toHaveBeenCalledTimes(1);
    const [dataUri, locale] = analyzeDocumentMock.mock.calls[0];
    expect(dataUri).toBe(`data:image/png;base64,${PNG_BYTES.toString("base64")}`);
    expect(locale).toBe("ar");
    expect(prismaMock.memberDocument.create.mock.calls[0][0].data.analysis).toBe("ملخص تجريبي للخطاب");
  });

  it("مع analyze لملف PDF: لا يستدعي تحليل الصور ويحفظ fileType=pdf", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(
      stagedBlob({
        mimeType: "application/pdf",
        byteSize: PDF_BYTES.length,
        ciphertext: new Uint8Array(encryptBufferToBytes(PDF_BYTES)),
      })
    );

    const res = await vaultPOST(
      jsonPost("/api/member/vault", { title: "عقد", uploadToken: UPLOAD_TOKEN, analyze: true })
    );
    expect(res.status).toBe(200);
    expect(analyzeDocumentMock).not.toHaveBeenCalled();
    const data = prismaMock.memberDocument.create.mock.calls[0][0].data;
    expect(data.fileType).toBe("pdf");
    expect(data.analysis).toBeNull();
  });

  it("فشل ربط الكتلة: يحذف المستند والكتلة اليتيمة ويعيد 500", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(stagedBlob());
    prismaMock.vaultBlob.update.mockRejectedValueOnce(new Error("db down"));

    const res = await vaultPOST(jsonPost("/api/member/vault", { title: "شهادة", uploadToken: UPLOAD_TOKEN }));
    expect(res.status).toBe(500);
    expect(prismaMock.memberDocument.delete).toHaveBeenCalledWith({ where: { id: "doc-1" } });
    expect(prismaMock.vaultBlob.deleteMany).toHaveBeenCalledWith({
      where: { id: "blob-1", documentId: null },
    });
  });

  it("فشل فك التشفير أثناء التحليل لا يُسقط حفظ المستند (analysis=null)", async () => {
    prismaMock.vaultBlob.findFirst.mockResolvedValue(
      stagedBlob({ ciphertext: new Uint8Array(Buffer.from("not-a-valid-ciphertext")) })
    );

    const res = await vaultPOST(
      jsonPost("/api/member/vault", { title: "خطاب", uploadToken: UPLOAD_TOKEN, analyze: true })
    );
    expect(res.status).toBe(200);
    expect(analyzeDocumentMock).not.toHaveBeenCalled();
    expect(prismaMock.memberDocument.create.mock.calls[0][0].data.analysis).toBeNull();
  });
});

// ───────────────────────────── GET /api/member/vault ─────────────────────────────

describe("GET /api/member/vault — بيانات وصفية فقط", () => {
  it("يعيد البيانات الوصفية بلا محتوى/ base64/ مرجع داخلي ولا يطلب الحمولة المشفّرة", async () => {
    prismaMock.memberDocument.findMany.mockResolvedValue([
      {
        id: "d-new",
        title: "مشفّر",
        category: "letter",
        analysis: "تحليل",
        status: "pending",
        fileType: "image",
        fileUrl: "vault://blob-1",
        createdAt: new Date("2026-12-14T10:00:00.000Z"),
        updatedAt: new Date("2026-12-14T10:05:00.000Z"),
        blob: { mimeType: "image/png", byteSize: 4321 },
      },
      {
        id: "d-legacy",
        title: "قديم",
        category: null,
        analysis: null,
        status: "pending",
        fileType: "image",
        fileUrl: `data:image/jpeg;base64,${PNG_BYTES.toString("base64")}`,
        createdAt: new Date("2026-12-13T10:00:00.000Z"),
        updatedAt: new Date("2026-12-13T10:00:00.000Z"),
        blob: null,
      },
      {
        id: "d-ext",
        title: "خارجي",
        category: null,
        analysis: null,
        status: "pending",
        fileType: "pdf",
        fileUrl: "https://example.blob.vercel-storage.com/scan.pdf",
        createdAt: new Date("2026-12-12T10:00:00.000Z"),
        updatedAt: new Date("2026-12-12T10:00:00.000Z"),
        blob: null,
      },
    ]);

    const res = await vaultGET(new Request("http://localhost/api/member/vault"));
    expect(res.status).toBe(200);
    const json = await res.json();

    const args = prismaMock.memberDocument.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ memberId: "m-1" });
    // استعلام القائمة لا يطلب ciphertext إطلاقًا
    expect(args.select.blob.select).toEqual({ mimeType: true, byteSize: true });
    expect(JSON.stringify(args.select)).not.toContain("ciphertext");

    expect(json.documents).toHaveLength(3);
    expect(json.documents[0]).toMatchObject({
      id: "d-new",
      hasFile: true,
      mimeType: "image/png",
      byteSize: 4321,
      legacy: false,
    });
    expect(json.documents[1]).toMatchObject({ id: "d-legacy", hasFile: true, legacy: true, mimeType: "image/jpeg" });
    expect(json.documents[2]).toMatchObject({ id: "d-ext", hasFile: true, legacy: false, mimeType: "application/pdf" });

    const raw = JSON.stringify(json);
    expect(raw).not.toContain("fileUrl");
    expect(raw).not.toContain("data:");
    expect(raw).not.toContain("base64");
    expect(raw).not.toContain("vault://");
    expect(raw).not.toContain("https://");
    expect(raw).not.toContain(PNG_BYTES.toString("base64"));
  });

  it("يرفض غير المسجّل (401)", async () => {
    getSessionUserMock.mockResolvedValueOnce(null);
    const res = await vaultGET(new Request("http://localhost/api/member/vault"));
    expect(res.status).toBe(401);
  });
});

// ───────────────────────────── GET /api/member/vault/[id]/file ─────────────────────────────

describe("GET /api/member/vault/[id]/file — فتح المستند للمالك فقط", () => {
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it("المالك: يستلم البايتات مفكوكة مع رؤوس آمنة", async () => {
    prismaMock.memberDocument.findFirst.mockResolvedValue({
      id: "doc-1",
      title: "بطاقة هوية",
      fileUrl: "vault://blob-1",
      blob: { ciphertext: new Uint8Array(encryptBufferToBytes(PNG_BYTES)), mimeType: "image/png" },
    });

    const res = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-1/file"), params("doc-1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("content-disposition")).toContain("inline;");
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG_BYTES)).toBe(true);

    // البحث مقيّد بعضوية صاحب الجلسة
    expect(prismaMock.memberDocument.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "doc-1", memberId: "m-1" },
        select: expect.objectContaining({ blob: { select: { ciphertext: true, mimeType: true } } }),
      })
    );
  });

  it("عضو آخر: 404 (البحث مقيّد بعضويته فلا يصل للمستند)", async () => {
    prismaMock.member.findUnique.mockResolvedValue({ id: "m-other" });
    prismaMock.memberDocument.findFirst.mockResolvedValue(null);

    const res = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-1/file"), params("doc-1"));
    expect(res.status).toBe(404);
    expect(prismaMock.memberDocument.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "doc-1", memberId: "m-other" } })
    );
  });

  it("بلا جلسة: 401 دون أي استعلام", async () => {
    getSessionUserMock.mockResolvedValueOnce(null);
    const res = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-1/file"), params("doc-1"));
    expect(res.status).toBe(401);
    expect(prismaMock.memberDocument.findFirst).not.toHaveBeenCalled();
  });

  it("توافق مؤقت: يخدم المستندات القديمة (data: URI) مفكوكة قبل الترحيل", async () => {
    prismaMock.memberDocument.findFirst.mockResolvedValue({
      id: "doc-legacy",
      title: "قديم",
      fileUrl: `data:image/jpeg;base64,${PNG_BYTES.toString("base64")}`,
      blob: null,
    });

    const res = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-legacy/file"), params("doc-legacy"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG_BYTES)).toBe(true);
  });

  it("مستند بلا كتلة وبلا مصدر: 404؛ وكتلة معطوبة: 500", async () => {
    prismaMock.memberDocument.findFirst.mockResolvedValueOnce({
      id: "doc-empty",
      title: "فارغ",
      fileUrl: "vault://blob-missing",
      blob: null,
    });
    const res1 = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-empty/file"), params("doc-empty"));
    expect(res1.status).toBe(404);

    prismaMock.memberDocument.findFirst.mockResolvedValueOnce({
      id: "doc-bad",
      title: "تالف",
      fileUrl: "vault://blob-1",
      blob: { ciphertext: new Uint8Array(Buffer.from("tampered-bytes")), mimeType: "image/png" },
    });
    const res2 = await vaultFileGET(new Request("http://localhost/api/member/vault/doc-bad/file"), params("doc-bad"));
    expect(res2.status).toBe(500);
  });
});

// ───────────────────────────── مسارات المشرف ─────────────────────────────

describe("مسارات مشرف الخزنة", () => {
  it("GET /api/admin/vault يعيد بيانات وصفية مع العضو بلا fileUrl ولا محتوى", async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: "u-adm", role: "admin" } });
    prismaMock.memberDocument.findMany.mockResolvedValue([
      {
        id: "d-new",
        title: "مشفّر",
        category: "letter",
        analysis: null,
        status: "pending",
        fileType: "image",
        fileUrl: "vault://blob-1",
        createdAt: new Date("2026-12-14T10:00:00.000Z"),
        updatedAt: new Date("2026-12-14T10:00:00.000Z"),
        blob: { mimeType: "image/png", byteSize: 99 },
        member: { id: "m-1", nameAr: "أحمد", nameNl: "Ahmad" },
      },
    ]);

    const res = await adminVaultGET(new Request("http://localhost/api/admin/vault"));
    expect(res.status).toBe(200);
    const json = await res.json();
    const args = prismaMock.memberDocument.findMany.mock.calls[0][0];
    expect(args.include.blob.select).toEqual({ mimeType: true, byteSize: true });
    expect(JSON.stringify(args.include)).not.toContain("ciphertext");

    expect(json.documents[0]).toMatchObject({
      id: "d-new",
      hasFile: true,
      mimeType: "image/png",
      member: { id: "m-1", nameAr: "أحمد", nameNl: "Ahmad" },
    });
    expect(JSON.stringify(json)).not.toContain("fileUrl");
    expect(JSON.stringify(json)).not.toContain("vault://");
  });

  it("GET /api/admin/vault يرفض غير المشرف (401)", async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: "u-1", role: "member" } });
    expect((await adminVaultGET(new Request("http://localhost/api/admin/vault"))).status).toBe(401);
  });

  it("GET /api/admin/vault/[id]/file: غير المشرف 401، المشرف يستلم البايتات مفكوكة", async () => {
    const params = { params: Promise.resolve({ id: "doc-1" }) };
    getServerSessionMock.mockResolvedValueOnce({ user: { id: "u-1", role: "member" } });
    const denied = await adminVaultFileGET(new Request("http://localhost/api/admin/vault/doc-1/file"), params);
    expect(denied.status).toBe(401);
    expect(prismaMock.memberDocument.findFirst).not.toHaveBeenCalled();

    getServerSessionMock.mockResolvedValueOnce({ user: { id: "u-adm", role: "admin" } });
    prismaMock.memberDocument.findFirst.mockResolvedValueOnce({
      id: "doc-1",
      title: "بطاقة",
      fileUrl: "vault://blob-1",
      blob: { ciphertext: new Uint8Array(encryptBufferToBytes(PDF_BYTES)), mimeType: "application/pdf" },
    });
    const ok = await adminVaultFileGET(new Request("http://localhost/api/admin/vault/doc-1/file"), params);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/pdf");
    expect(ok.headers.get("content-disposition")).toContain("document.pdf");
    expect(Buffer.from(await ok.arrayBuffer()).equals(PDF_BYTES)).toBe(true);
  });
});
