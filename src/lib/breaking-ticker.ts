import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { isPureLocaleText, localizeCategory } from "@/lib/language-guard";

export const TICKER_SETTING_KEY = "breaking_ticker";
export const SYRIA_TV_RSS_URL = "https://www.syria.tv/rss";

// الفئات التي يجب استبعادها من شريط الأخبار العاجلة
const EXCLUDED_TICKER_CATEGORIES = ["رياضة", "تكنولوجيا", "تقنية"] as const; // i18n-ignore — قيم تصنيف مخزّنة في قاعدة البيانات

export interface TickerItem {
  id: string;
  title: string;
  url: string | null;
  slug: string | null;
  category: string;
  external: boolean;
}

export interface BreakingTickerPayload {
  enabled: boolean;
  source: "syria_tv" | "community" | "mixed" | "fallback" | "disabled";
  items: TickerItem[];
}

const RSS_CACHE_TTL_MS = 5 * 60_000;
let rssCache: { items: TickerItem[]; fetchedAt: number } | null = null;

function decodeXmlText(raw: string): string {
  return raw
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSyriaTvRssXml(xml: string, limit = 5): TickerItem[] {
  const items: TickerItem[] = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    if (items.length >= limit) break;
    const block = match[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const title = decodeXmlText(titleMatch?.[1] ?? "");
    const rawUrl = decodeXmlText(linkMatch?.[1] ?? "");
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : null;

    if (!title || !isPureLocaleText(title, "ar")) continue;

    items.push({
      id: `syriatv-${items.length + 1}`,
      title,
      url: safeUrl,
      slug: null,
      category: "syria_tv",
      external: Boolean(safeUrl),
    });
  }

  return items;
}

export async function fetchSyriaTvTickerItems(limit = 5): Promise<TickerItem[]> {
  if (rssCache && Date.now() - rssCache.fetchedAt < RSS_CACHE_TTL_MS) {
    return rssCache.items.slice(0, limit);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(SYRIA_TV_RSS_URL, {
      signal: controller.signal,
      headers: { "User-Agent": "SGN-Platform/1.0" },
      cache: "no-store",
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = parseSyriaTvRssXml(xml, limit);
    if (parsed.length > 0) {
      rssCache = { items: parsed, fetchedAt: Date.now() };
    }
    return parsed;
  } catch {
    return [];
  }
}

export async function getBreakingTickerEnabled(): Promise<boolean> {
  try {
    const row = await prisma.appSetting.findUnique({
      where: { key: TICKER_SETTING_KEY },
      select: { value: true },
    });
    if (!row) return true;
    const parsed = JSON.parse(row.value);
    return parsed?.enabled !== false;
  } catch {
    return true;
  }
}

export async function setBreakingTickerEnabled(enabled: boolean): Promise<boolean> {
  await prisma.appSetting.upsert({
    where: { key: TICKER_SETTING_KEY },
    update: { value: JSON.stringify({ enabled: Boolean(enabled) }) },
    create: { key: TICKER_SETTING_KEY, value: JSON.stringify({ enabled: Boolean(enabled) }) },
  });
  return Boolean(enabled);
}

export function resetTickerCacheForTests() {
  rssCache = null;
}

function toTickerItem(r: { id: string; title: string; slug: string | null; category: string | null }, safeLocale: "ar" | "en" | "nl"): TickerItem {
  return {
    id: r.id,
    title: r.title,
    url: null,
    slug: r.slug,
    category: localizeCategory(r.category || "", safeLocale),
    external: false,
  };
}

/**
 * هل يجب استبعاد الفئة من شريط الأخبار العاجلة؟
 * الرياضة والتقنية تُستبعد من الأقسام العامة.
 */
function isExcludedCategory(category: string | null | undefined): boolean {
  if (!category) return false;
  return EXCLUDED_TICKER_CATEGORIES.includes(category as any);
}

export async function getBreakingTickerPayload(
  locale = "ar",
  excludeSlugs: string[] = []
): Promise<BreakingTickerPayload> {
  const safeLocale = locale === "nl" || locale === "en" ? locale : "ar";
  const enabled = await getBreakingTickerEnabled();
  if (!enabled) {
    return { enabled: false, source: "disabled", items: [] };
  }

  const excluded = new Set(excludeSlugs);

  const [communityRows, syriaRows, generalRows, syriaRss] = await Promise.all([
    prisma.post.findMany({
      where: { 
        published: true, 
        locale: safeLocale, 
        newsCategory: "community",
        category: { notIn: EXCLUDED_TICKER_CATEGORIES },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 10,
      select: { id: true, title: true, slug: true, category: true },
    }).catch(() => []),
    prisma.post.findMany({
      where: { 
        published: true, 
        locale: safeLocale, 
        newsCategory: "syria",
        category: { notIn: EXCLUDED_TICKER_CATEGORIES },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 10,
      select: { id: true, title: true, slug: true, category: true },
    }).catch(() => []),
    prisma.post.findMany({
      // استبعاد الرياضة والتقنية من أخبار هولندا/العامة
      where: { 
        published: true, 
        locale: safeLocale, 
        newsCategory: "partner_general",
        category: { notIn: EXCLUDED_TICKER_CATEGORIES },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 10,
      select: { id: true, title: true, slug: true, category: true },
    }).catch(() => []),
    safeLocale === "ar" ? fetchSyriaTvTickerItems(3) : Promise.resolve([] as TickerItem[]),
  ]);

  const pick = (rows: { id: string; title: string; slug: string | null; category: string | null }[], n: number) =>
    rows
      .filter((r) => r.slug && !excluded.has(r.slug) && isPureLocaleText(r.title, safeLocale) && !isExcludedCategory(r.category))
      .slice(0, n)
      .map((r) => toTickerItem(r, safeLocale));

  const communityItems = pick(communityRows, 3);
  const syriaItems = pick(syriaRows, 3);
  const generalItems = pick(generalRows, 2);

  // Mix in order: community, syria, general (interleaved feel) and keep unique
  const seen = new Set<string>();
  const mixed: TickerItem[] = [];
  const pushUnique = (item: TickerItem) => {
    const key = item.slug || item.id;
    if (seen.has(key)) return;
    seen.add(key);
    mixed.push(item);
  };

  const buckets = [communityItems, syriaItems, generalItems];
  const maxLen = Math.max(...buckets.map((b) => b.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const b of buckets) if (b[i]) pushUnique(b[i]);
  }

  // For Arabic, if DB has little Syria content, supplement with Syria RSS
  if (safeLocale === "ar" && syriaItems.length < 2) {
    for (const item of syriaRss) pushUnique(item);
  }

  if (mixed.length > 0) {
    return { enabled: true, source: "mixed", items: mixed.slice(0, 10) };
  }

  // Fallback to Syria RSS alone (ar) then welcome
  if (safeLocale === "ar" && syriaRss.length > 0) {
    return { enabled: true, source: "syria_tv", items: syriaRss };
  }

  return {
    enabled: true,
    source: "fallback",
    items: [
      {
        id: "welcome-fallback",
        title: getApiMessage(safeLocale, "breaking.welcomeFallback"),
        url: null,
        slug: null,
        category: getApiMessage(safeLocale, "breaking.label"),
        external: false,
      },
    ],
  };
}