#!/usr/bin/env node
/**
 * تدقيق جودة محتوى الأخبار والصور عبر API العام، بلا كتابة في قاعدة البيانات.
 *
 * الاستخدام:
 *   node scripts/audit-content-quality.mjs
 *   node scripts/audit-content-quality.mjs --base=https://sgn-drab.vercel.app --pages=2 --limit=100
 *   node scripts/audit-content-quality.mjs --json-out=/tmp/sgn-content.json --md-out=/tmp/sgn-content.md
 *   node scripts/audit-content-quality.mjs --strict
 */

import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const item = args.find((arg) => arg.startsWith(`--${name}=`));
  return item ? item.slice(name.length + 3) : fallback;
};
const base = getArg("base", process.env.SITE_URL || "https://sgn-drab.vercel.app").replace(/\/$/, "");
const pages = Math.max(1, Math.min(10, Number(getArg("pages", "2")) || 2));
const limit = Math.max(1, Math.min(100, Number(getArg("limit", "100")) || 100));
const strict = args.includes("--strict");
const jsonOut = getArg("json-out", "");
const mdOut = getArg("md-out", "");
const locales = ["ar", "en", "nl"];
const arabicScript = /[\u0600-\u06FF]/;

const issueDefinitions = {
  arabic_in_latin_locale: { level: "error", label: "نص عربي في قسم إنجليزي/هولندي" },
  arabic_source_label: { level: "error", label: "اسم مصدر عربي في قسم لاتيني" },
  placeholder_image: { level: "warning", label: "صورة بديلة placeholder" },
  missing_image: { level: "warning", label: "صورة مفقودة" },
  proxied_remote_image: { level: "info", label: "صورة خارجية عبر بروكسي الموقع" },
  thin_content: { level: "warning", label: "مقتطف قصير أو مفقود" },
  duplicate_title_across_locales: { level: "warning", label: "عنوان متطابق بين أكثر من لغة" },
};

const issues = Object.fromEntries(Object.keys(issueDefinitions).map((key) => [key, []]));
const byLocale = Object.fromEntries(locales.map((locale) => [locale, { scanned: 0, total: null, pages: 0 }]));
const allPosts = [];

function addIssue(key, locale, post, detail = "") {
  if (issues[key].length >= 250) return;
  issues[key].push({
    locale,
    id: post?.id || null,
    slug: post?.slug || null,
    title: post?.title || null,
    source: post?.source || null,
    sourceLabel: post?.sourceLabel || null,
    image: post?.image || null,
    detail,
  });
}

async function fetchPage(locale, offset) {
  const url = new URL(`${base}/api/news`);
  url.searchParams.set("locale", locale);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  const response = await fetch(url, { headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${locale} offset=${offset}: HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.posts)) throw new Error(`${locale} offset=${offset}: invalid response`);
  return data;
}

for (const locale of locales) {
  for (let page = 0; page < pages; page++) {
    const offset = page * limit;
    const data = await fetchPage(locale, offset);
    byLocale[locale].pages += 1;
    if (byLocale[locale].total === null) byLocale[locale].total = data.total ?? null;
    if (data.posts.length === 0) break;

    for (const post of data.posts) {
      byLocale[locale].scanned += 1;
      allPosts.push({ locale, post });

      if (locale !== "ar") {
        const textFields = [
          ["title", post.title],
          ["excerpt", post.excerpt],
          ["summary", post.summary],
          ["category", post.category],
        ];
        for (const [field, value] of textFields) {
          if (typeof value === "string" && arabicScript.test(value)) {
            addIssue("arabic_in_latin_locale", locale, post, field);
          }
        }
        if (typeof post.sourceLabel === "string" && arabicScript.test(post.sourceLabel)) {
          addIssue("arabic_source_label", locale, post, "sourceLabel");
        }
      }

      const image = typeof post.image === "string" ? post.image : "";
      if (!image) addIssue("missing_image", locale, post);
      else if (image.includes("/api/placeholder")) addIssue("placeholder_image", locale, post);
      else if (image.includes("/api/media")) addIssue("proxied_remote_image", locale, post);

      const excerpt = typeof post.excerpt === "string" ? post.excerpt.trim() : "";
      const summary = typeof post.summary === "string" ? post.summary.trim() : "";
      if (excerpt.length < 30 && summary.length < 30) addIssue("thin_content", locale, post);
    }

    if (data.posts.length < limit) break;
  }
}

// العناوين المتطابقة عبر اللغات إشارة تحريرية فقط، وليست خطأً قاطعًا.
const titleLocales = new Map();
for (const { locale, post } of allPosts) {
  const key = String(post.title || "").trim().toLowerCase();
  if (!key) continue;
  if (!titleLocales.has(key)) titleLocales.set(key, new Set());
  titleLocales.get(key).add(locale);
}
for (const { locale, post } of allPosts) {
  const key = String(post.title || "").trim().toLowerCase();
  const found = titleLocales.get(key);
  if (found && found.size > 1) {
    addIssue("duplicate_title_across_locales", locale, post, [...found].join(","));
  }
}

const summary = Object.fromEntries(
  Object.entries(issues).map(([key, rows]) => [key, { ...issueDefinitions[key], count: rows.length, samples: rows.slice(0, 12) }])
);
const errorCount = Object.entries(summary).reduce((sum, [, value]) => sum + (value.level === "error" ? value.count : 0), 0);
const warningCount = Object.entries(summary).reduce((sum, [, value]) => sum + (value.level === "warning" ? value.count : 0), 0);
const report = {
  generatedAt: new Date().toISOString(),
  base,
  scanned: Object.values(byLocale).reduce((sum, row) => sum + row.scanned, 0),
  byLocale,
  errorCount,
  warningCount,
  issues: summary,
};

if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2) + "\n");
if (mdOut) {
  const lines = [
    "# تقرير جودة أخبار SGN",
    "",
    `- الوقت: ${report.generatedAt}`,
    `- الموقع: ${base}`,
    `- عدد الأخبار المفحوصة: ${report.scanned}`,
    `- أخطاء لغوية: ${errorCount}`,
    `- تحذيرات تحريرية/صور: ${warningCount}`,
    "",
    "| اللغة | مفحوص | إجمالي API | صفحات |",
    "|---|---:|---:|---:|",
    ...locales.map((locale) => `| ${locale} | ${byLocale[locale].scanned} | ${byLocale[locale].total ?? "—"} | ${byLocale[locale].pages} |`),
    "",
  ];
  for (const [key, value] of Object.entries(summary)) {
    lines.push(`## ${value.label} (${value.count})`, "");
    if (value.count === 0) lines.push("لا توجد حالات.", "");
    else {
      lines.push("| اللغة | العنوان | المصدر | التفصيل |", "|---|---|---|---|");
      for (const row of value.samples) {
        const safe = (text) => String(text || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
        lines.push(`| ${row.locale} | ${safe(row.title)} | ${safe(row.sourceLabel || row.source)} | ${safe(row.detail)} |`);
      }
      lines.push("");
    }
  }
  writeFileSync(mdOut, lines.join("\n") + "\n");
}

console.log(`\n🔎 تدقيق المحتوى: ${report.scanned} خبرًا`);
for (const locale of locales) console.log(`   ${locale}: ${byLocale[locale].scanned}`);
for (const [key, value] of Object.entries(summary)) {
  const icon = value.level === "error" ? "❌" : value.level === "warning" ? "⚠️" : "ℹ️";
  console.log(`${icon} ${value.label}: ${value.count}`);
}
if (jsonOut) console.log(`JSON: ${jsonOut}`);
if (mdOut) console.log(`Markdown: ${mdOut}`);

process.exit(strict && errorCount > 0 ? 1 : 0);
