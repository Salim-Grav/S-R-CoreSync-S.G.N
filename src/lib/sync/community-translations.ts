import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { sanitizeSyncedContent } from "@/lib/sanitize-html";
import { translateArticleToLocale } from "./translator";

/**
 * تعبئة أرشيف أخبار الجالية إلى القسمين الإنجليزي والهولندي.
 *
 * المصادر: `sy-nl.org` + `youtube` + `facebook-sgn` — كلها كانت عربية فقط
 * (`translate` معطّل)، فكان قسم الجالية وشريط الأخبار في /en و/nl شبه فارغين.
 * بعد تفعيل الترجمة في `src/lib/sync/types.ts` تُترجم الأخبار الجديدة تلقائياً
 * أثناء المزامنة، وهذه الدالة تعالج الأرشيف القديم صفاً بصف.
 *
 * لكل صف عربي (`locale=ar`, `newsCategory=community`) ينقصه صف باللغة الهدف
 * بنفس `sourceKey`، نترجم العنوان والجسم وننشئ صفاً مستقلاً. لا نعدّل الصف
 * العربي أبداً، والدالة قابلة للاستئناف (الصفوف الموجودة تُستثنى تلقائياً).
 */

export type CommunityTargetLocale = "en" | "nl";

export interface BackfillCommunityOptions {
  /** أقصى عدد أخبار (صفوف عربية) لكل تشغيل. */
  limit?: number;
  /** اللغات الهدف. افتراضياً الإنجليزية والهولندية. */
  targets?: CommunityTargetLocale[];
  /** سقف زمني كلي بالمللي ثانية (0 = بلا سقف). على Vercel استخدم ~40 ثانية. */
  timeBudgetMs?: number;
  /** مهلة داخلية لكل نداء ترجمة (تمنح منطق إعادة المحاولة مجالاً لانتظار 429). */
  perArticleBudgetMs?: number;
  /** مهلة بين الأخبار. */
  delayMs?: number;
  /**
   * عند نفاد حصة المزوّد: 0 = توقّف نظيف فوراً (مناسب للدوال السحابية)،
   * وقيمة > 0 = انتظر ثم أعِد المحاولة (مناسب للسكربت المحلي).
   */
  quotaWaitMs?: number;
  maxQuotaRetries?: number;
}

export interface BackfillCommunityResult {
  created: number;
  failed: number;
  /** عدد الترجمات الناقصة قبل التشغيل. */
  missing: number;
  /** الصفوف التي عولجت فعلاً. */
  processed: number;
  quotaExhausted: boolean;
  titles: string[];
}

interface SourceRow {
  id: string;
  title: string;
  content: string;
  excerpt: string | null;
  image: string | null;
  videoId: string | null;
  slug: string | null;
  category: string;
  tags: string | null;
  source: string | null;
  sourceKey: string;
  sourceLabel: string | null;
  membersOnly: boolean;
  authorId: string | null;
  departmentId: string | null;
  province: string | null;
  city: string | null;
  relatedEventId: string | null;
  relatedTaskId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * نماذج الترجمة للتدوير عند نفاد حصة أحدها. لكل نموذج على Groq حصة منفصلة،
 * فالتدوير يضاعف المتنفّس المجاني بلا تكلفة. يُقرأ من البيئة في كل تشغيل.
 */
const TRANSLATION_MODELS = (
  process.env.BACKFILL_MODELS ||
  process.env.SYNC_TRANSLATE_MODELS ||
  "openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b"
)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

/** يبدّل SYNC_TRANSLATE_MODEL إلى النموذج التالي (الترجمة تقرأه في كل نداء). */
function rotateTranslationModel(): string | null {
  if (TRANSLATION_MODELS.length < 2) return null;
  const current = process.env.SYNC_TRANSLATE_MODEL || TRANSLATION_MODELS[0];
  const idx = TRANSLATION_MODELS.indexOf(current);
  const next = TRANSLATION_MODELS[(idx + 1) % TRANSLATION_MODELS.length];
  if (!next || next === current) return null;
  process.env.SYNC_TRANSLATE_MODEL = next;
  process.env.GROQ_MODEL = next;
  return next;
}

function isQuotaError(message: string): boolean {
  return /tokens per day|tokens per minute|per minute \((?:TPM|OTPM)|rate_limit_exceeded|Request too large|\b429\b|rate limits?/i.test(
    message
  );
}

/** slug الصف المترجم: نفس أساس العربي + لاحقة اللغة (نفس قاعدة db-sync). */
async function translatedSlug(
  baseSlug: string | null,
  target: CommunityTargetLocale
): Promise<string | null> {
  if (!baseSlug) return null;
  const root = baseSlug.replace(/-(?:en|nl)$/i, "");
  const candidate = `${root}-${target}`;
  const taken = await prisma.post.findUnique({ where: { slug: candidate }, select: { id: true } });
  return taken ? null : candidate;
}

async function createTranslatedRow(
  row: SourceRow,
  target: CommunityTargetLocale,
  deadline: number
): Promise<{ ok: boolean; reason?: string; title?: string }> {
  const translated = await translateArticleToLocale(
    {
      title: row.title,
      content: row.content,
      excerpt: row.excerpt || "",
      category: row.category,
      tags: [],
      source: row.source || "",
      sourceUrl: "",
      author: "",
      publishedAt: row.publishedAt || row.createdAt,
      mediaUrls: [],
      iframes: [],
    },
    target,
    deadline,
    "ar"
  );

  const unchanged = translated.title === row.title && translated.content === row.content;
  if (unchanged || !translated.title) return { ok: false, reason: "unchanged" };

  const slug = await translatedSlug(row.slug, target);
  // slug مأخوذ ⇒ صف آخر بنفس العنوان موجود؛ لا نُنشئ تكراراً.
  if (row.slug && !slug) return { ok: false, reason: "slug-taken" };

  await prisma.post.create({
    data: {
      title: translated.title,
      content: sanitizeSyncedContent(translated.content),
      excerpt: translated.excerpt || null,
      // summary عربي في الصف العربي — لو نُسخ لظهر نص عربي في /en و/nl.
      summary: null,
      image: row.image,
      videoId: row.videoId,
      slug: slug || undefined,
      category: row.category,
      tags: row.tags,
      source: row.source,
      sourceKey: row.sourceKey,
      sourceLabel: row.sourceLabel,
      newsCategory: "community",
      membersOnly: row.membersOnly,
      authorId: row.authorId,
      departmentId: row.departmentId,
      province: row.province,
      city: row.city,
      relatedEventId: row.relatedEventId,
      relatedTaskId: row.relatedTaskId,
      status: "published",
      published: true,
      featured: false,
      isPinned: false,
      views: 0,
      publishedAt: row.publishedAt || row.createdAt,
      createdAt: row.createdAt,
      locale: target,
    },
  });

  return { ok: true, title: translated.title };
}

export async function backfillCommunityTranslations(
  options: BackfillCommunityOptions = {}
): Promise<BackfillCommunityResult> {
  const limit = Math.max(1, options.limit ?? 10);
  const targets = (options.targets ?? ["en", "nl"]).filter(
    (t): t is CommunityTargetLocale => t === "en" || t === "nl"
  );
  const timeBudgetMs = options.timeBudgetMs ?? 0;
  const perArticleBudgetMs = options.perArticleBudgetMs ?? 15_000;
  const delayMs = options.delayMs ?? 0;
  const quotaWaitMs = options.quotaWaitMs ?? 0;
  const maxQuotaRetries = options.maxQuotaRetries ?? 0;

  const startedAt = Date.now();
  const overBudget = () => timeBudgetMs > 0 && Date.now() - startedAt >= timeBudgetMs;

  const arPosts = (await prisma.post.findMany({
    where: {
      published: true,
      locale: "ar",
      newsCategory: "community",
      sourceKey: { not: null },
    },
    select: {
      id: true, title: true, content: true, excerpt: true, image: true, videoId: true,
      slug: true, category: true, tags: true, source: true, sourceKey: true,
      sourceLabel: true, membersOnly: true, authorId: true, departmentId: true,
      province: true, city: true, relatedEventId: true, relatedTaskId: true,
      publishedAt: true, createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  })) as SourceRow[];

  // استعلام واحد بألف معرّف قد يتجاوز حدّ متغيّرات SQLite — نُقسّمه.
  const existing: { sourceKey: string; locale: string }[] = [];
  const allKeys = arPosts.map((p) => p.sourceKey);
  for (let i = 0; i < allKeys.length; i += 250) {
    const chunk = allKeys.slice(i, i + 250);
    const rows = await prisma.post.findMany({
      where: { locale: { in: targets }, sourceKey: { in: chunk } },
      select: { sourceKey: true, locale: true },
    });
    existing.push(...(rows as { sourceKey: string; locale: string }[]));
  }
  const have = new Set(existing.map((e) => `${e.sourceKey}:${e.locale}`));
  const missingFor = (p: SourceRow) => targets.filter((t) => !have.has(`${p.sourceKey}:${t}`));

  const missingTotal = arPosts.reduce((n, p) => n + missingFor(p).length, 0);
  const queue = arPosts
    .map((post) => ({ post, missing: missingFor(post) }))
    .filter((x) => x.missing.length > 0)
    .slice(0, limit);

  const result: BackfillCommunityResult = {
    created: 0,
    failed: 0,
    missing: missingTotal,
    processed: 0,
    quotaExhausted: false,
    titles: [],
  };

  if (queue.length === 0) return result;

  let consecutiveFails = 0;

  outer: for (const { post, missing } of queue) {
    if (overBudget()) break;
    result.processed++;

    for (const target of missing) {
      let quotaRetries = 0;
      let softRetries = 0;
      while (true) {
        try {
          const deadline = Date.now() + perArticleBudgetMs;
          const res = await createTranslatedRow(post, target, deadline);
          if (res.ok) {
            result.created++;
            consecutiveFails = 0;
            if (res.title) result.titles.push(`${target}: ${res.title}`);
            logger.info("Sync", `Community translation ${target} ← ${post.title.slice(0, 60)}`);
            break;
          }

          // slug مأخوذ = صف آخر بنفس العنوان؛ لا فائدة من إعادة المحاولة.
          if (res.reason === "slug-taken") {
            result.failed++;
            consecutiveFails++;
            logger.warn(
              "Sync",
              `Community translation skipped (slug taken) for ${target}: ${post.title.slice(0, 50)}`
            );
            break;
          }

          // «unchanged» غالباً بسبب نفاد حصة الدقيقة في منتصف الجسم (يرجّع نصاً
          // فارغاً) — ليس رفضاً دائماً. ننتظر ونبدّل النموذج ونعيد المحاولة.
          if (quotaWaitMs > 0 && softRetries < maxQuotaRetries && !overBudget()) {
            softRetries++;
            const rotated = rotateTranslationModel();
            logger.warn(
              "Sync",
              `Community translation retry (${softRetries}/${maxQuotaRetries}) for ${target}` +
                (rotated ? ` — model → ${rotated}` : "") +
                `: ${post.title.slice(0, 45)}`
            );
            await sleep(Math.max(1_500, Math.min(quotaWaitMs, 20_000)));
            continue;
          }

          result.failed++;
          consecutiveFails++;
          logger.warn(
            "Sync",
            `Community translation skipped (${res.reason}) for ${target}: ${post.title.slice(0, 50)}`
          );
          break;
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);

          if (isQuotaError(msg)) {
            if (quotaWaitMs > 0 && quotaRetries < maxQuotaRetries && !overBudget()) {
              quotaRetries++;
              const rotated = rotateTranslationModel();
              logger.warn(
                "Sync",
                `Community translation quota (${quotaRetries}/${maxQuotaRetries})` +
                  (rotated ? ` — model → ${rotated}` : "") +
                  ` — waiting ${quotaWaitMs}ms`
              );
              await sleep(quotaWaitMs);
              continue;
            }
            result.quotaExhausted = true;
            logger.warn("Sync", `Community translation quota exhausted — stopping: ${msg.slice(0, 120)}`);
            break outer;
          }

          result.failed++;
          consecutiveFails++;
          logger.warn("Sync", `Community translation failed (${target}): ${msg.slice(0, 120)}`);
          break;
        }
      }
    }

    if (consecutiveFails >= 5) {
      logger.warn("Sync", "Community translation: 5 consecutive failures — stopping early");
      break;
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  return result;
}
