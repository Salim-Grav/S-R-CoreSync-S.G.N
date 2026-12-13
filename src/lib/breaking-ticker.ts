import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { isPureLocaleText, localizeCategory } from "@/lib/language-guard";

export const TICKER_SETTING_KEY = "breaking_ticker";
export const SYRIA_TV_RSS_URL = "https://www.syria.tv/rss";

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
  source: "syria_tv" | "community" | "fallback" | "disabled";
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

export async function getBreakingTickerPayload(
  locale = "ar",
  excludeSlugs: string[] = []
): Promise<BreakingTickerPayload> {
  const safeLocale = locale === "nl" || locale === "en" ? locale : "ar";
  const enabled = await getBreakingTickerEnabled();
  if (!enabled) {
    return { enabled: false, source: "disabled", items: [] };
  }

  // للعربية: جلب عاجل تلفزيون سوريا عبر RSS أولاً (تطبيق العزل اللغوي: عربي فقط في القسم العربي)
  if (safeLocale === "ar") {
    const syriaItems = await fetchSyriaTvTickerItems(5);
    if (syriaItems.length > 0) {
      return { enabled: true, source: "syria_tv", items: syriaItems };
    }
  }

  // احتياط / للأقسام غير العربية: إعلانات وأخبار الجالية المثبتة ثم الأحدث باللغة نفسها
  const excluded = new Set(excludeSlugs);
  const rows = await prisma.post
    .findMany({
      where: {
        published: true,
        locale: safeLocale,
        newsCategory: "community",
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 15,
      select: { id: true, title: true, slug: true, category: true },
    })
    .catch(() => []);

  const communityItems: TickerItem[] = rows
    .filter((r) => r.slug && !excluded.has(r.slug) && isPureLocaleText(r.title, safeLocale))
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      title: r.title,
      url: null,
      slug: r.slug!,
      category: localizeCategory(r.category || "", safeLocale),
      external: false,
    }));

  if (communityItems.length > 0) {
    return { enabled: true, source: "community", items: communityItems };
  }

  // نص ترحيبي احتياطي معزول لغوياً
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
