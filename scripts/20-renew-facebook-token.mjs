#!/usr/bin/env node
/**
 * scripts/20-renew-facebook-token.mjs
 *
 * تحديث توكن صفحة فيسبوك بعد تجديده من Meta Business Suite.
 * لا يكتب أي سرّ داخل الكود: التوكن يُقرأ من ملف محلي أو من المتغيّر NEW_FACEBOOK_TOKEN.
 *
 * الاستخدام:
 *   node --env-file=.env scripts/20-renew-facebook-token.mjs <path-to-token-file>
 *   NEW_FACEBOOK_TOKEN="..." node --env-file=.env scripts/20-renew-facebook-token.mjs
 *
 * يتحقق السكربت من: صلاحية التوكن، عدم انتهائه، صلاحية pages_read_engagement،
 * ومطابقته لمعرّف الصفحة، ثم يحدّث .env وكل متغيرات FACEBOOK_PAGE_TOKEN على منصة النشر
 * (Vercel عبر VERCEL_TOKEN أو Coolify عبر COOLIFY_API_URL + COOLIFY_TOKEN).
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("-"));
const token = (process.env.NEW_FACEBOOK_TOKEN || (file && existsSync(file) ? readFileSync(file, "utf8") : ""))
  .trim()
  .replace(/^["']|["']$/g, "")
  .trim();

if (!token) {
  console.error("الاستخدام: node --env-file=.env scripts/20-renew-facebook-token.mjs <path-to-token-file>");
  process.exit(1);
}

const pageId = process.env.FACEBOOK_PAGE_ID;
const appId = process.env.FACEBOOK_CLIENT_ID;
const appSecret = process.env.FACEBOOK_CLIENT_SECRET;
const coolifyUrl = process.env.COOLIFY_API_URL;
const coolifyToken = process.env.COOLIFY_TOKEN;
const coolifyServiceId = process.env.COOLIFY_SERVICE_ID;
const api = "https://graph.facebook.com/v19.0";

function die(msg) {
  console.error("❌ " + msg);
  process.exit(1);
}

async function graph(path, accessToken) {
  const url = `${api}/${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetch(url, { cache: "no-store" });
  const json = await res.json();
  return { ok: res.ok, json };
}

async function validate() {
  // debug_token ب التوكن نفسه: يعمل مع System User وتوكن الصفحة الدائم.
  let d = await graph(`debug_token?input_token=${encodeURIComponent(token)}`, token);
  if (!d.json.data && appId && appSecret) {
    d = await graph(`debug_token?input_token=${encodeURIComponent(token)}`, `${appId}|${appSecret}`);
  }
  if (!d.json.data?.is_valid) {
    die("التوكن غير صالح: " + (d.json.error?.message || "unknown error"));
  }
  const expiresAt = d.json.data.expires_at ?? 0;
  const scopes = d.json.data.scopes || [];
  if (expiresAt !== 0 && expiresAt - Date.now() / 1000 < 7 * 86_400) {
    die(`التوكن ينتهي قريباً (${new Date(expiresAt * 1000).toISOString()}) — استخدم System User token دائم`);
  }
  if (!scopes.includes("pages_read_engagement")) {
    die("التوكن لا يملك pages_read_engagement; scopes=" + JSON.stringify(scopes));
  }
  console.log(`✅ التوكن صالح | expires=${expiresAt === 0 ? "never" : new Date(expiresAt * 1000).toISOString()} | scopes=${scopes.join(",")}`);

  if (pageId) {
    const page = await graph(`${pageId}?fields=id,name`, token);
    if (!page.ok) die("التوكن لا يصل إلى الصفحة " + pageId + ": " + (page.json.error?.message || ""));
    console.log(`✅ الصفحة: ${page.json.name} (${page.json.id})`);
    const feed = await graph(`${pageId}/feed?limit=1`, token);
    if (!feed.ok) die("قراءة المنشورات فشلت: " + (feed.json.error?.message || ""));
    console.log("✅ قراءة feed تعمل (pages_read_engagement فعّال)");
  }
}

function updateEnvFile() {
  if (!existsSync(".env")) die(".env غير موجود");
  const src = readFileSync(".env", "utf8");
  if (!/^FACEBOOK_PAGE_TOKEN=/m.test(src)) die("لا يوجد FACEBOOK_PAGE_TOKEN في .env");
  writeFileSync(".env", src.replace(/^FACEBOOK_PAGE_TOKEN=.*$/m, `FACEBOOK_PAGE_TOKEN=${token}`));
  console.log("✅ .env تحدّث");
}

async function updateCoolify() {
  if (!coolifyUrl || !coolifyToken) {
    die("COOLIFY_API_URL أو COOLIFY_TOKEN غير متوفر — شغّل بـ node --env-file=.env");
  }
  const H = { Authorization: `Bearer ${coolifyToken}`, "Content-Type": "application/json" };

  // جلب قائمة المتغيرات البيئية للخدمة
  const listUrl = `${coolifyUrl.replace(/\/$/, "")}/api/v3/services/${coolifyServiceId}/env-variables`;
  const listRes = await fetch(listUrl, { headers: H, cache: "no-store" });
  if (!listRes.ok) {
    const j = await listRes.json().catch(() => ({}));
    die("قراءة متغيرات Coolify فشلت: " + (j.error?.message || listRes.status));
  }
  const j = await listRes.json();
  const rows = Array.isArray(j) ? j : (j.envVariables || j.data || []);
  const target = rows.filter((e) => e.key === "FACEBOOK_PAGE_TOKEN" || e.name === "FACEBOOK_PAGE_TOKEN");
  for (const e of target) {
    const id = e.id ?? e._id;
    const patchUrl = `${coolifyUrl.replace(/\/$/, "")}/api/v3/services/${coolifyServiceId}/env-variables/${id}`;
    const r = await fetch(patchUrl, {
      method: "PATCH",
      headers: H,
      body: JSON.stringify({ key: "FACEBOOK_PAGE_TOKEN", value: token }),
      cache: "no-store",
    });
    if (!r.ok) {
      const p = await r.json().catch(() => ({}));
      die(`تحديث ${id} فشل: ` + (p.error?.message || p.message || r.status));
    }
    console.log(`✅ Coolify FACEBOOK_PAGE_TOKEN تحدّث`);
  }
  if (target.length === 0) {
    console.log("⚠️ لا يوجد FACEBOOK_PAGE_TOKEN على خدمة Coolify — تم تحديث .env فقط");
  }
}

async function updatePlatform() {
  if (coolifyUrl && coolifyToken) {
    await updateCoolify();
    return;
  }
  // لا توجد منصة نشر مضبوطة — ننبه المستخدم لتحديث المتغير يدوياً
  console.log("⚠️ لا توجد منصة نشر مضبوطة (VERCEL_TOKEN أو COOLIFY_API_URL + COOLIFY_TOKEN).");
  console.log("   تم تحديث .env محلياً فقط. يرجى تحديث FACEBOOK_PAGE_TOKEN يدوياً على منصة النشر.");
}

await validate();
updateEnvFile();
await updatePlatform();
console.log("\n✅ انتهى. أعد النشر إن لزم: npm run ship:fast -- \"chore: تحديث توكن فيسبوك\"");
