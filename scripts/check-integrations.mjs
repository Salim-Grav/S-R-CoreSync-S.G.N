#!/usr/bin/env node
/**
 * scripts/check-integrations.mjs
 *
 * فحص حالة التكاملات الخارجية **بلا كشف أي سرّ**.
 * يطبع لكل تكامل: مضبوط؟ / يعمل فعلاً؟ / ماذا ينقص بالضبط.
 *
 * الاستخدام:
 *   node --env-file=.env scripts/check-integrations.mjs
 *   node --env-file=.env scripts/check-integrations.mjs --json
 *
 * لا يكتب أي شيء في قاعدة البيانات ولا يرسل رسائل — قراءة فقط.
 */

const results = [];
const add = (name, status, detail) => results.push({ name, status, detail });
const mask = (v) => (!v ? "" : v.length <= 8 ? "***" : `${v.slice(0, 4)}…${v.slice(-4)}`);

const env = process.env;

/* ─────────────── Upstash Redis (حدّ الطلبات المشترك) ─────────────── */
async function checkRedis() {
  const url = env.REDIS_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.REDIS_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    add("Redis", "missing", "مطلوب في الإنتاج — بدونه يعمل حدّ الطلبات بذاكرة كل نسخة بشكل منفصل.");
    return;
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:") throw new Error("non-https");
  } catch {
    add("Redis", "error", "REDIS_URL يجب أن يكون رابط Upstash HTTPS صالحًا.");
    return;
  }
  try {
    const res = await fetch(`${parsedUrl.toString().replace(/\/$/, "")}/ping`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const text = (await res.text()).slice(0, 60);
    if (res.ok && /PONG/i.test(text)) add("Redis", "ok", `PING→${text.trim()}`);
    else add("Redis", "error", `HTTP ${res.status}: ${text}`);
  } catch (error) {
    add("Redis", "error", String(error?.message || error).slice(0, 120));
  }
}

/* ─────────────── Vercel Blob (تخزين صور المزامنة) ─────────────── */
async function checkBlob() {
  const token = env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    add("Blob", "missing", "غير مضبوط — الصور تبقى روابط خارجية عبر /api/media (يعمل، لكن بلا نسخ محلي).");
    return;
  }
  // تنسيق Vercel: vercel_blob_rw_<storeId>_<secret>
  const ok = /^vercel_blob_rw_[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(token);
  if (!ok) {
    add("Blob", "error", `التوكن لا يطابق تنسيق Vercel (${mask(token)})`);
    return;
  }
  try {
    const res = await fetch("https://blob.vercel-storage.com/", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    // 401 = توكن خاطئ، 400/405 = التوكن مقبول لكن الطلب ناقص
    if (res.status === 401 || res.status === 403) add("Blob", "error", `HTTP ${res.status} — التوكن مرفوض`);
    else add("Blob", "ok", `التوكن صالح (HTTP ${res.status} على قائمة التخزين)`);
  } catch (error) {
    add("Blob", "error", String(error?.message || error).slice(0, 120));
  }
}

/* ─────────────── Facebook (مزامنة المنشورات) ─────────────── */
async function checkFacebook() {
  const token = env.FACEBOOK_PAGE_TOKEN;
  const pageId = env.FACEBOOK_PAGE_ID;
  if (!token) {
    add("Facebook", "missing", "لا توكن — مزامنة فيسبوك معطّلة.");
    return;
  }
  try {
    const debug = await fetch(
      `https://graph.facebook.com/v19.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(10_000) }
    );
    const data = await debug.json().catch(() => ({}));
    const info = data?.data || {};
    if (info.is_valid === false) {
      add("Facebook", "error", `التوكن غير صالح (${info.error?.message || "invalid"})`);
      return;
    }
    const expires = Number(info.expires_at || 0);
    if (expires === 0) {
      add("Facebook", "ok", "توكن دائم (expires_at=0) وصلاحياته " + (info.scopes || []).join(","));
    } else {
      const days = Math.floor((expires * 1000 - Date.now()) / 86_400_000);
      add(
        "Facebook",
        days > 7 ? "ok" : days > 0 ? "expiring" : "error",
        `ينتهي بعد ${days} يوماً (expires_at=${expires})`
      );
    }
    if (pageId) {
      const page = await fetch(
        `https://graph.facebook.com/v19.0/${pageId}?fields=name&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(10_000) }
      );
      const pdata = await page.json().catch(() => ({}));
      if (!page.ok) add("Facebook-page", "error", `تعذّر قراءة الصفحة: ${pdata?.error?.message || page.status}`);
      else add("Facebook-page", "ok", `الصفحة: ${pdata?.name || pageId}`);
    }
  } catch (error) {
    add("Facebook", "error", String(error?.message || error).slice(0, 120));
  }
}

/* ─────────────── Mollie (مؤجَّل) ─────────────── */
async function checkMollie() {
  const key = env.MOLLIE_API_KEY;
  if (!key) {
    add("Mollie", "disabled", "مؤجَّل بقرار صاحب المشروع — /pricing يعرض تحويلاً بنكياً بمرجع.");
    return;
  }
  try {
    const res = await fetch("https://api.mollie.com/v2/methods?count=1", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) add("Mollie", "ok", `المفتاح يعمل (${key.startsWith("test_") ? "test" : "live"})`);
    else add("Mollie", "error", `HTTP ${res.status}`);
  } catch (error) {
    add("Mollie", "error", String(error?.message || error).slice(0, 120));
  }
}

/* ─────────────── مزوّدو AI (وجود فقط) ─────────────── */
function checkAi() {
  const provider = env.AI_PROVIDER || "";
  const map = {
    groq: env.GROQ_API_KEY,
    gemini: env.GEMINI_API_KEY,
    openai: env.OPENAI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
    deepseek: env.DEEPSEEK_API_KEY,
  };
  if (provider && map[provider]) add("AI", "ok", `${provider} — المفتاح موجود (${mask(map[provider])})`);
  else if (provider) add("AI", "error", `AI_PROVIDER=${provider} لكن المفتاح المقابل غير مضبوط`);
  else add("AI", "missing", "AI_PROVIDER غير مضبوط");

  if (env.GEMINI_API_KEY) add("Vision", "ok", `GEMINI_API_KEY موجود (${env.GEMINI_VISION_MODEL || "بلا موديل محدّد"})`);
  else add("Vision", "missing", "لا مفتاح رؤية — قراءة الهوية بالذكاء الاصطناعي معطّلة");

  if (env.SYNC_TRANSLATE_PROVIDER && env.SYNC_TRANSLATE_MODEL)
    add("SyncTranslate", "ok", `${env.SYNC_TRANSLATE_PROVIDER} / ${env.SYNC_TRANSLATE_MODEL}`);
  else add("SyncTranslate", "missing", "الترجمة التلقائية للمزامنة غير مضبوطة");
}

/* ─────────────── قاعدة البيانات ─────────────── */
function checkDb() {
  const hasTurso = Boolean(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN);
  add("Database", hasTurso ? "ok" : "missing", hasTurso ? "Turso مضبوط" : "لا بيانات Turso — سيُستخدم ملف محلي");
}

const only = process.argv.slice(2).find((a) => !a.startsWith("--"));

const checks = [
  ["database", checkDb],
  ["redis", checkRedis],
  ["blob", checkBlob],
  ["facebook", checkFacebook],
  ["mollie", checkMollie],
  ["ai", checkAi],
];

for (const [name, fn] of checks) {
  if (only && only !== name) continue;
  await fn();
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  const icon = { ok: "✅", missing: "⛔", error: "❌", expiring: "⚠️", disabled: "⏸️" };
  console.log("\n🔌 فحص التكاملات الخارجية\n" + "─".repeat(60));
  for (const r of results) {
    console.log(`${icon[r.status] || "❔"} ${r.name.padEnd(16)} ${r.status.toUpperCase()}`);
    if (r.detail) console.log(`     ${r.detail}`);
  }
  const blocking = results.filter((r) => r.status === "error");
  console.log("─".repeat(60));
  console.log(blocking.length === 0 ? "لا أخطاء — ما ينقص هو مفاتيح اختيارية فقط." : `${blocking.length} خطأ يحتاج إصلاحاً.`);
}

process.exit(results.some((r) => r.status === "error") ? 1 : 0);
