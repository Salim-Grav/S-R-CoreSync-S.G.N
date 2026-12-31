/**
 * scripts/33-migrate-vault-encryption.ts
 *
 * S-02 — ترحيل مستندات الخزنة القديمة:
 *   MemberDocument.fileUrl التي تبدأ بـ "data:<mime>;base64,..." (محتوى مقروء في القاعدة)
 *   → تُشفَّر AES-256-GCM (نفس غلاف src/lib/crypto.ts الثنائي) وتُخزَّن في VaultBlob،
 *     ثم يصبح fileUrl مرجعًا قصيرًا "vault://<blobId>" بلا أي محتوى.
 *
 * آمن لإعادة التشغيل (idempotent): يختار فقط الصفوف التي ما زالت data: URI،
 * ويتحقق من وجود كتلة سابقة لنفس documentId قبل الإدراج.
 *
 * الاستخدام:
 *   node node_modules/tsx/dist/cli.mjs scripts/33-migrate-vault-encryption.ts
 *   ... --dry-run            # عرض ما سيُرحَّل فقط
 *   ... --target=local|turso # تحديد القاعدة يدويًا (الافتراضي: local إلا داخل Vercel/USE_TURSO=1)
 */
import "dotenv/config";
import { createClient } from "@libsql/client";
import { randomUUID } from "node:crypto";
import { encryptBufferToBytes } from "../src/lib/crypto";

const VAULT_REF = "vault://";
const MAX_BYTES = 5 * 1024 * 1024;
const DATA_URI_RE = /^data:(image\/(?:jpeg|jpg|png|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i;

const args = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const getArg = (name: string) => {
  const found = args.find((a) => a.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : undefined;
};

function cleanEnv(value: string | undefined): string {
  return (value ?? "").replace(/[^\x20-\x7E]/g, "").trim().replace(/^["']|["']$/g, "");
}

const target = getArg("target");
const useTurso =
  target === "turso" ||
  (target !== "local" &&
    (process.env.USE_TURSO === "1" || process.env.NODE_ENV === "production") &&
    Boolean(process.env.TURSO_DATABASE_URL) &&
    Boolean(process.env.TURSO_AUTH_TOKEN));

function resolveClient() {
  if (useTurso) {
    const rawUrl = cleanEnv(process.env.TURSO_DATABASE_URL);
    const url = rawUrl && !/^[a-z]+:\/\//i.test(rawUrl) ? `libsql://${rawUrl}` : rawUrl;
    return {
      label: `Turso (${url.replace(/\/\/.*@/, "//***@").slice(0, 48)}…)`,
      client: createClient({ url, authToken: cleanEnv(process.env.TURSO_AUTH_TOKEN) }),
    };
  }
  const raw = (process.env.DATABASE_URL || "file:./prisma/dev.db").trim().replace(/^["']|["']$/g, "");
  if (!raw.startsWith("file:")) {
    console.error(`❌ DATABASE_URL ليس ملفًا محليًا (${raw.slice(0, 12)}…) ولا توجد بيانات Turso صالحة.`);
    process.exit(1);
  }
  return { label: `ملف محلي (${raw.slice("file:".length)})`, client: createClient({ url: raw }) };
}

async function main() {
  const { label, client } = resolveClient();
  const dryRun = has("--dry-run");
  console.log(`🔐 ترحيل تشفير الخزنة (S-02) — الهدف: ${label}${dryRun ? " [dry-run]" : ""}`);

  const rows = await client.execute(
    `SELECT "id", "memberId", "fileUrl" FROM "MemberDocument" WHERE "fileUrl" LIKE 'data:%'`
  );

  if (rows.rows.length === 0) {
    console.log("✅ لا توجد مستندات قديمة بصيغة data: — لا شيء للترحيل.");
    client.close();
    return;
  }

  const secret = (process.env.ENCRYPTION_SECRET || process.env.NEXTAUTH_SECRET || "").trim();
  if (secret.length < 16 && !dryRun) {
    console.error(
      "❌ ENCRYPTION_SECRET (أو NEXTAUTH_SECRET) غير مضبوط أو أقصر من 16 حرفًا — لا يمكن تشفير المستندات."
    );
    client.close();
    process.exit(1);
  }

  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows.rows) {
    const id = String(row.id);
    const memberId = String(row.memberId);
    const rawUrl = String(row.fileUrl ?? "");
    const match = DATA_URI_RE.exec(rawUrl.trim());
    if (!match) {
      skipped += 1;
      console.warn(`⚠️ تخطّي ${id}: صيغة data URI غير مدعومة أو تالفة.`);
      continue;
    }
    const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      skipped += 1;
      console.warn(`⚠️ تخطّي ${id}: حجم غير مقبول (${buffer.length} بايت).`);
      continue;
    }

    if (dryRun) {
      console.log(`• [dry-run] ${id}: ${mimeType} — ${buffer.length} بايت`);
      continue;
    }

    try {
      // idempotent: إن وُجدت كتلة سابقة لنفس المستند (فشل جزئي سابق) نعيد استخدامها
      const existing = await client.execute({
        sql: `SELECT "id" FROM "VaultBlob" WHERE "documentId" = ? LIMIT 1`,
        args: [id],
      });
      let blobId: string;
      if (existing.rows.length > 0) {
        blobId = String(existing.rows[0].id);
      } else {
        blobId = randomUUID();
        const ciphertext = encryptBufferToBytes(buffer);
        await client.execute({
          sql: `INSERT INTO "VaultBlob" ("id", "memberId", "documentId", "ciphertext", "mimeType", "byteSize", "createdAt")
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [blobId, memberId, id, new Uint8Array(ciphertext), mimeType, buffer.length, new Date().toISOString()],
        });
      }
      await client.execute({
        sql: `UPDATE "MemberDocument" SET "fileUrl" = ? WHERE "id" = ?`,
        args: [`${VAULT_REF}${blobId}`, id],
      });
      migrated += 1;
      console.log(`✓ ${id}: ${mimeType} (${buffer.length} بايت) → ${VAULT_REF}${blobId}`);
    } catch (e) {
      failed += 1;
      console.error(`❌ فشل ${id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const remaining = await client.execute(
    `SELECT COUNT(*) AS c FROM "MemberDocument" WHERE "fileUrl" LIKE 'data:%'`
  );
  const left = Number(remaining.rows[0]?.c ?? 0);

  if (dryRun) {
    console.log(`📊 [dry-run] ${rows.rows.length} صفًا بصيغة data: (${skipped} غير قابل للقراءة).`);
  } else {
    console.log(
      `📊 النتيجة: ${migrated} مرحّل، ${skipped} متخطّى، ${failed} فشل — المتبقي بصيغة data: ${left}.`
    );
  }
  client.close();
  if (failed > 0 || (!dryRun && left > 0)) process.exit(1);
}

main().catch((e) => {
  console.error("❌ خطأ غير متوقع في ترحيل الخزنة:", e);
  process.exit(1);
});
