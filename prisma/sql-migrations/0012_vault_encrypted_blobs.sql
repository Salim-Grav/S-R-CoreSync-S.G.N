-- 0012_vault_encrypted_blobs.sql
-- S-02: تخزين مشفّر لمستندات الخزنة
--   جدول VaultBlob يحمل حمولة AES-256-GCM ثنائية [version(1) | iv(12) | tag(16) | ciphertext]
--   column type BLOB. المستندات الجديدة تُربط به عبر documentId، والمراجع في MemberDocument.fileUrl
--   تصبح مرجعًا قصيرًا vault://<blobId> بلا أي محتوى.
--   ترحيل المستندات القديمة (data: URI) يتم عبر scripts/33-migrate-vault-encryption.ts

CREATE TABLE IF NOT EXISTS "VaultBlob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "memberId" TEXT NOT NULL,
    "documentId" TEXT,
    "ciphertext" BLOB NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "uploadTokenHash" TEXT,
    "uploadExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VaultBlob_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VaultBlob_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "MemberDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "VaultBlob_documentId_key" ON "VaultBlob"("documentId");
CREATE UNIQUE INDEX IF NOT EXISTS "VaultBlob_uploadTokenHash_key" ON "VaultBlob"("uploadTokenHash");
CREATE INDEX IF NOT EXISTS "VaultBlob_memberId_idx" ON "VaultBlob"("memberId");
CREATE INDEX IF NOT EXISTS "VaultBlob_uploadExpiresAt_idx" ON "VaultBlob"("uploadExpiresAt");
