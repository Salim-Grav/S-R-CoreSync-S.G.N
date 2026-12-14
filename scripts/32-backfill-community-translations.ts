// scripts/32-backfill-community-translations.ts
//
// تعبئة أرشيف أخبار الجالية إلى /en و/nl.
//
// المصادر (sy-nl.org + youtube + facebook-sgn) كانت عربية فقط، فكان قسم
// «أخبار الجالية» وشريط الأخبار في القسمين الإنجليزي والهولندي شبه فارغين.
// بعد تفعيل الترجمة في `src/lib/sync/types.ts` تُترجم الأخبار الجديدة تلقائياً،
// وهذا السكربت يلحق الأرشيف القديم. المنطق نفسه مستخدم في
// `src/lib/sync/community-translations.ts` (يستدعيه أيضاً مهمة Vercel المجدولة).
//
// متغيّرات البيئة (كلها اختيارية):
//   BACKFILL_LIMIT      عدد الأخبار لكل تشغيل (افتراضي 10)
//   BACKFILL_TARGETS    اللغات الهدف مفصولة بفواصل (افتراضي en,nl)
//   BACKFILL_DELAY_MS   مهلة بين الأخبار (افتراضي 3000)
//   BACKFILL_MAX_MS     سقف زمني للتشغيل (0 = بلا حدّ)
//   BACKFILL_QUOTA_WAIT_MS / BACKFILL_QUOTA_RETRIES  الصبر على نفاد الحصة
//
// التشغيل:
//   npm run ai:backfill-community
//   BACKFILL_LIMIT=40 BACKFILL_MAX_MS=1800000 npm run ai:backfill-community

import "dotenv/config";
import { prisma } from "../src/lib/db";
import { backfillCommunityTranslations } from "../src/lib/sync/community-translations";

const LIMIT = Number(process.env.BACKFILL_LIMIT) || 10;
const DELAY_MS = Number(process.env.BACKFILL_DELAY_MS) || 3000;
const MAX_MS = Number(process.env.BACKFILL_MAX_MS) || 0;
const QUOTA_WAIT_MS = Number(process.env.BACKFILL_QUOTA_WAIT_MS) || 60_000;
const QUOTA_MAX_RETRIES = Number(process.env.BACKFILL_QUOTA_RETRIES) || 40;
const TARGETS = (process.env.BACKFILL_TARGETS || "en,nl")
  .split(",")
  .map((t) => t.trim())
  .filter((t) => t === "en" || t === "nl") as ("en" | "nl")[];

async function main() {
  const result = await backfillCommunityTranslations({
    limit: LIMIT,
    targets: TARGETS,
    timeBudgetMs: MAX_MS,
    delayMs: DELAY_MS,
    // مهم: مهلة أكبر من 15 ثانية الافتراضية حتى يستطيع منطق إعادة المحاولة
    // انتظار حدود «توكن/دقيقة» بدل أن يفشل بصمت ويرجّع النص كما هو.
    perArticleBudgetMs: 120_000,
    quotaWaitMs: QUOTA_WAIT_MS,
    maxQuotaRetries: QUOTA_MAX_RETRIES,
  });

  for (const line of result.titles) console.log(`  ✅ ${line}`);

  console.log(
    `\n✅ created=${result.created} | failed=${result.failed} | ` +
      `missing=${result.missing} | quotaExhausted=${result.quotaExhausted}`
  );
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("FAILED:", e.message);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
