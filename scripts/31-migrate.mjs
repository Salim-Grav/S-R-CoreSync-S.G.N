#!/usr/bin/env node
/**
 * scripts/31-migrate.mjs
 *
 * بديل آمن عن `prisma db push --accept-data-loss` على قاعدة الإنتاج (Turso).
 *
 * لماذا؟
 *  - `prisma migrate` لا يدعم عناوين `libsql://` (Turso) بلا سيرفر وكيل.
 *  - `db push` يقبل `--accept-data-loss` ويعيد بناء الجداول بلا سؤال ⇒ خطر فقدان بيانات.
 *
 * الطريقة:
 *  - ملفات SQL مرتّبة في `prisma/sql-migrations/NNNN-name.sql`.
 *  - جدول تتبّع `_sgn_migrations (name TEXT PRIMARY KEY, appliedAt TEXT NOT NULL)`.
 *  - كل ملف يُطبَّق مرة واحدة داخل batch ذرّي، ويُسجّل اسمه بعد النجاح.
 *  - الملفات يجب أن تكون idempotent بأوامر `IF NOT EXISTS` حيث أمكن.
 *
 * الاستخدام:
 *   node scripts/31-migrate.mjs            # طبّق المعلّق
 *   node scripts/31-migrate.mjs --status   # اعرض المطبَّق والمعلّق
 *   node scripts/31-migrate.mjs --dry-run  # اعرض المعلّق فقط
 *   node scripts/31-migrate.mjs --target=local|turso
 *
 * لا أسرار في الكود: تقرأ من متغيّرات البيئة / .env فقط.
 */

import "dotenv/config";
import { createClient } from "@libsql/client";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = "prisma/sql-migrations";
const TRACKER = "_sgn_migrations";

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const getArg = (name) => {
  const found = args.find((a) => a.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : undefined;
};

const useTurso =
  getArg("target") === "turso" ||
  (getArg("target") !== "local" &&
    (process.env.USE_TURSO === "1" ||
      Boolean(process.env.VERCEL)) &&
    Boolean(process.env.TURSO_DATABASE_URL) &&
    Boolean(process.env.TURSO_AUTH_TOKEN));

function resolveClient() {
  if (useTurso) {
    return {
      label: `Turso (${(process.env.TURSO_DATABASE_URL || "").replace(/\/\/.*@/, "//***@").slice(0, 48)}…)`,
      client: createClient({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN,
      }),
    };
  }

  const raw = (process.env.DATABASE_URL || "file:./prisma/dev.db").trim().replace(/^["']|["']$/g, "");
  if (!raw.startsWith("file:")) {
    // عنوان غير محلي بلا توكن Turso: نرفض التخمين بدل الكتابة في مكان مجهول
    console.error(`❌ DATABASE_URL ليس ملفاً محلياً (${raw.slice(0, 12)}…) ولا توجد بيانات Turso صالحة.`);
    process.exit(1);
  }
  const file = raw.slice("file:".length);
  return { label: `ملف محلي (${file})`, client: createClient({ url: raw }) };
}

/** يقسّم ملف SQL إلى عبارات منفصلة (يحذف تعليقات السطر ويحترم النصوص) */
function splitStatements(source) {
  const withoutComments = source
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  const statements = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < withoutComments.length; i++) {
    const ch = withoutComments[i];
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function listMigrations() {
  if (!existsSync(MIGRATIONS_DIR)) return [];
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((file) => ({
      name: file.replace(/\.sql$/, ""),
      file: join(MIGRATIONS_DIR, file),
    }));
}

async function ensureTracker(client) {
  await client.execute(
    `CREATE TABLE IF NOT EXISTS "${TRACKER}" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" TEXT NOT NULL)`
  );
}

async function appliedNames(client) {
  const rs = await client.execute(`SELECT name FROM "${TRACKER}" ORDER BY name`);
  return new Set(rs.rows.map((row) => String(row.name)));
}

/** أخطاء تعني «التغيير موجود أصلاً» ⇒ تُتجاهل لتبقى الترحيلات قابلة للإعادة. */
const ALREADY_APPLIED = /duplicate column name|already exists|duplicate index/i;

/**
 * ينفّذ عبارات ترحيل واحدة داخل batch ذرّي (إما كلها أو لا شيء).
 * إن فشل الـbatch بسبب خطأ «موجود أصلاً»، يُعاد التنفيذ عبارة بعبارة مع تجاهل
 * تلك الأخطاء فقط — أي خطأ آخر يوقف الترحيل ويتركه غير مسجَّل.
 */
async function applyStatements(client, statements, name) {
  try {
    await client.batch(statements, "write");
    return;
  } catch (error) {
    if (!ALREADY_APPLIED.test(String(error?.message || ""))) throw error;
    console.log(`   ↺ ${name}: تغييرات موجودة مسبقاً — إعادة تنفيذ متسامحة`);
  }

  for (const sql of statements) {
    try {
      await client.execute(sql);
    } catch (error) {
      if (ALREADY_APPLIED.test(String(error?.message || ""))) continue;
      throw error;
    }
  }
}

async function main() {
  const { label, client } = resolveClient();
  console.log(`🧱 ترحيلات SQL — الهدف: ${label}`);

  try {
    await ensureTracker(client);
    const applied = await appliedNames(client);
    const files = listMigrations();
    const pending = files.filter((f) => !applied.has(f.name));

    if (has("--status") || has("--dry-run")) {
      console.log(`   المطبَّق: ${applied.size} / المعلّق: ${pending.length}`);
      for (const f of files) console.log(`   ${applied.has(f.name) ? "✅" : "⏳"} ${f.name}`);
      return;
    }

    if (pending.length === 0) {
      console.log(`   لا ترحيلات معلّقة (${files.length} مطبَّق).`);
      return;
    }

    for (const migration of pending) {
      const statements = splitStatements(readFileSync(migration.file, "utf-8"));
      console.log(`   ⏳ ${migration.name} — ${statements.length} عبارة`);
      if (statements.length > 0) {
        await applyStatements(client, statements, migration.name);
      }
      await client.execute({
        sql: `INSERT INTO "${TRACKER}" ("name", "appliedAt") VALUES (?, ?)`,
        args: [migration.name, new Date().toISOString()],
      });
      console.log(`   ✅ ${migration.name}`);
    }

    console.log(`🎉 اكتملت الترحيلات: ${pending.length} جديد / ${files.length} إجمالي.`);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error("❌ فشل الترحيل:", error.message);
  process.exit(1);
});
