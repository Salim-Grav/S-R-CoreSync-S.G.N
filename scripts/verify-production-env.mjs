#!/usr/bin/env node
/**
 * فحص جاهزية متغيّرات بيئة الإنتاج بلا طباعة أي سرّ.
 *
 * الاستخدام:
 *   node scripts/verify-production-env.mjs
 *   node scripts/verify-production-env.mjs --json
 *
 * لا يتصل بأي خدمة خارجية ولا يكتب في قاعدة البيانات.
 */

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const env = process.env;

const checks = [];
const add = (name, ok, level, detail) => checks.push({ name, ok, level, detail });
const secret = (...names) => names.map((name) => (env[name] || "").trim()).find(Boolean) || "";
const isSecret = (value, min = 32) => value.length >= min;
const isHttpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  } catch {
    return false;
  }
};

const nextAuthSecret = secret("NEXTAUTH_SECRET");
const encryptionSecret = secret("ENCRYPTION_SECRET");
const tursoUrl = secret("TURSO_DATABASE_URL");
const tursoToken = secret("TURSO_AUTH_TOKEN");
const redisUrl = secret("REDIS_URL", "UPSTASH_REDIS_REST_URL");
const redisToken = secret("REDIS_TOKEN", "UPSTASH_REDIS_REST_TOKEN");
const cronSecret = secret("CRON_SECRET");
const adminSecret = secret("SGN_ADMIN_SECRET");
const mobileSecret = secret("MOBILE_TOKEN_SECRET");
const appUrl = secret("NEXT_PUBLIC_APP_URL", "NEXTAUTH_URL");

add("NEXTAUTH_SECRET", isSecret(nextAuthSecret), "error", "مطلوب وبطول 32 حرفًا على الأقل.");
add("ENCRYPTION_SECRET", isSecret(encryptionSecret), "error", "مطلوب لتشفير مستندات الخزنة، وبطول 32 حرفًا على الأقل.");
add("TURSO_DATABASE_URL", Boolean(tursoUrl), "error", "مطلوب لقاعدة الإنتاج.");
add("TURSO_AUTH_TOKEN", Boolean(tursoToken), "error", "مطلوب لقاعدة الإنتاج.");
add("REDIS_URL", Boolean(redisUrl), "error", "مطلوب في الإنتاج: REDIS_URL أو UPSTASH_REDIS_REST_URL.");
add("REDIS_TOKEN", Boolean(redisToken), "error", "مطلوب في الإنتاج: REDIS_TOKEN أو UPSTASH_REDIS_REST_TOKEN.");
add("CRON_SECRET", isSecret(cronSecret), "error", "مطلوب لحماية مسارات المزامنة والـCron.");
add("SGN_ADMIN_SECRET", isSecret(adminSecret), "error", "مطلوب لحماية مسارات الإدارة.");
add("MOBILE_TOKEN_SECRET", isSecret(mobileSecret), "error", "مطلوب لتوقيع توكن تطبيق الموبايل.");
add("APP_URL", isHttpsUrl(appUrl), "error", "يجب أن يكون رابط إنتاج HTTPS وليس localhost.");

if (redisUrl) {
  let redisUrlValid = false;
  try {
    const parsed = new URL(redisUrl.startsWith("libsql://") ? redisUrl : redisUrl);
    redisUrlValid = parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    redisUrlValid = false;
  }
  add("REDIS_URL_FORMAT", redisUrlValid, "error", "رابط Upstash يجب أن يكون HTTPS صالحًا.");
}

const blobToken = secret("BLOB_READ_WRITE_TOKEN");
add("BLOB_READ_WRITE_TOKEN", Boolean(blobToken), "warning", "موصى به لتخزين صور المزامنة بشكل دائم.");

const aiProvider = (env.AI_PROVIDER || "").trim();
const aiKeyByProvider = {
  groq: secret("GROQ_API_KEY"),
  gemini: secret("GEMINI_API_KEY"),
  openai: secret("OPENAI_API_KEY"),
  anthropic: secret("ANTHROPIC_API_KEY"),
  deepseek: secret("DEEPSEEK_API_KEY"),
};
add("AI_PROVIDER", !aiProvider || Boolean(aiKeyByProvider[aiProvider]), "warning", "إن ضُبط المزود فيجب أن يكون مفتاحه موجودًا.");

const errors = checks.filter((check) => !check.ok && check.level === "error");
const warnings = checks.filter((check) => !check.ok && check.level === "warning");

if (asJson) {
  console.log(JSON.stringify({ ok: errors.length === 0, checks, errors: errors.length, warnings: warnings.length }, null, 2));
} else {
  console.log("\n🔐 فحص جاهزية بيئة الإنتاج\n" + "─".repeat(64));
  for (const check of checks) {
    const icon = check.ok ? "✅" : check.level === "error" ? "❌" : "⚠️";
    console.log(`${icon} ${check.name.padEnd(24)} ${check.ok ? "OK" : check.level.toUpperCase()}`);
    if (!check.ok) console.log(`   ${check.detail}`);
  }
  console.log("─".repeat(64));
  console.log(errors.length === 0 ? "✅ البيئة جاهزية." : `❌ ${errors.length} متغيّر إلزامي ناقص أو غير صالح.`);
  if (warnings.length > 0) console.log(`⚠️ ${warnings.length} تحذير غير مانع.`);
}

process.exit(errors.length === 0 ? 0 : 1);
