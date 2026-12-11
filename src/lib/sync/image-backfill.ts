/**
 * Backfill صورة الخبر من صفحة المصدر نفسها عندما لا تعطيها الخلاصة.
 *
 * الواقع: خلاصات RSS (Euronews/NOS/NU/Tweakers...) كثيرة منها بلا `<enclosure>`
 * أو `<media:content>`، فيُحفظ الخبر بلا صورة ويظهر بالـ placeholder. المصادر
 * التي تُقرأ كصفحات HTML تمرّ على extractor وتلتقط أول صورة، لكن مسار RSS لا
 * يزور الصفحة أصلاً. هنا نزورها مرة واحدة فقط عند غياب الصورة.
 *
 * قيود متعمّدة:
 * - سقف زمني ٨ ثوانٍ لكل صفحة، وفشل صامت (لا يُفشل المزامنة).
 * - ميزانية ثابتة لكل تشغيل (`MAX_BACKFILL_PER_RUN`) حتى لا نضاعف زمن الدالة.
 * - نرفض الشعارات والأيقونات والصور الصغيرة والصورة العامة المتكررة.
 * - لا نعيد `data:` ولا روابط نسبية.
 */

/** عدد أقصى من زيارات الصفحات في تشغيل مزامنة واحد */
export const MAX_BACKFILL_PER_RUN = 6;

/** نافذة إعادة تعيين الميزانية (كل استدعاء /api/sync له ميزانيته) */
const BUDGET_WINDOW_MS = 10 * 60_000;
let budgetUsed = 0;
let budgetWindowStart = Date.now();

/**
 * هل يمكننا زيارة صفحة أخرى الآن؟ الميزانية مشتركة على مستوى العملية حتى لا
 * تستهلك المزامنة وقتها كله في صفحات بطيئة.
 */
export function canBackfillNow(): boolean {
  if (Date.now() - budgetWindowStart > BUDGET_WINDOW_MS) {
    budgetUsed = 0;
    budgetWindowStart = Date.now();
  }
  if (budgetUsed >= MAX_BACKFILL_PER_RUN) return false;
  budgetUsed += 1;
  return true;
}

const PAGE_TIMEOUT_MS = 8_000;

/** نطاقات/كلمات تدل على شعار أو أيقونة أو صورة غير خبرية */
const JUNK_PATTERN =
  /(?:logo|favicon|\bicon\b|sprite|placeholder|default[-_]?image|avatar|gravatar|badge|pixel|tracking|spinner|loading|share[-_]?(?:icon|button)|sgn_02)/i;

function cleanUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const url = raw.replace(/&amp;/g, "&").trim();
  if (!/^https?:\/\//i.test(url)) return null;
  if (JUNK_PATTERN.test(url)) return null;
  return url;
}

function metaContent(html: string, key: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return m[1];
  }
  return null;
}

/** أول صورة حقيقية داخل جسم الصفحة (نتخطّى الشعارات والصور الصغيرة) */
function firstInlineImage(html: string): string | null {
  // نفضّل ما داخل <article> إن وُجد، وإلا الصفحة كلها
  const article = html.match(/<article\b[\s\S]*?<\/article>/i)?.[0];
  const scope = article ?? html;
  for (const m of scope.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = m[1];
    // src قد يكون data: (lazy) فيكون data-src هو الحقيقي
    const url =
      cleanUrl(attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1]) ||
      cleanUrl(attrs.match(/\bdata-src=["']([^"']+)["']/i)?.[1]) ||
      cleanUrl(attrs.match(/\bdata-original=["']([^"']+)["']/i)?.[1]);
    if (!url) continue;
    const width = parseInt(attrs.match(/\bwidth=["'](\d+)["']/i)?.[1] || "0", 10);
    const height = parseInt(attrs.match(/\bheight=["'](\d+)["']/i)?.[1] || "0", 10);
    if ((width > 0 && width < 200) || (height > 0 && height < 120)) continue;
    return url;
  }
  return null;
}

/**
 * يستخرج أفضل صورة من HTML صفحة الخبر: og:image ← twitter:image ← أول <img>.
 * دالة نقية (بلا شبكة) قابلة للاختبار.
 */
export function extractBestImageFromHtml(html: string): string | null {
  if (!html) return null;
  return (
    cleanUrl(metaContent(html, "og:image")) ||
    cleanUrl(metaContent(html, "og:image:url")) ||
    cleanUrl(metaContent(html, "twitter:image")) ||
    firstInlineImage(html)
  );
}

/** مضيفات صفحاتها لا تكشف صورة للزوّار المجهولين (JS/تسجيل دخول) */
const NON_SCRAPABLE_HOSTS = [
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "youtu.be",
  "x.com",
  "twitter.com",
  "tiktok.com",
];

/** هل الرابط صفحة خبر فعلية (لا خلاصة RSS ولا صفحة رئيسية ولا شبكة اجتماعية)؟ */
export function isArticleUrl(raw: string | null | undefined): boolean {
  if (!raw || !/^https?:\/\//i.test(raw)) return false;
  if (/(?:\/rss(?:[/?]|$)|[?&]feed=|\/feed(?:\/|$))/i.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.pathname.replace(/\/+$/, "") === "") return false;
    const host = parsed.hostname.replace(/^www\./, "");
    if (NON_SCRAPABLE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * يزور صفحة الخبر ويستخرج صورة. يرجّع null عند أي فشل.
 * لا يرمي استثناءً أبداً — الصورة كمالية ولا يجوز أن تُفشل المزامنة.
 */
export async function fetchArticleImage(
  sourceUrl: string | null | undefined
): Promise<string | null> {
  if (!isArticleUrl(sourceUrl)) return null;
  const url = sourceUrl as string;
  try {
    let referer = "https://www.google.com/";
    try {
      referer = new URL(url).origin + "/";
    } catch {}
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: referer,
      },
    });
    if (!res.ok) return null;
    // حماية بسيطة من صفحات ضخمة غير متوقعة
    const html = (await res.text()).slice(0, 400_000);
    return extractBestImageFromHtml(html);
  } catch {
    return null;
  }
}
