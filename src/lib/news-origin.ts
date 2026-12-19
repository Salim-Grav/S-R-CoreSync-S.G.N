import { getApiMessage } from "@/lib/api-messages";

export const POST_NEWS_CATEGORIES = ["community", "syria", "partner_general"] as const;
export type PostNewsCategory = (typeof POST_NEWS_CATEGORIES)[number];

export function normalizePostNewsCategory(value: unknown): PostNewsCategory {
  if (value === "partner_general") return "partner_general";
  if (value === "syria") return "syria";
  return "community";
}

export function normalizeSourceLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, 100);
  return trimmed.length > 0 ? trimmed : null;
}

const PARTNER_SOURCE_LABELS: Record<string, string> = {
  "nos-netherlands": "NOS Nieuws",
  "euronews-europe": "Euronews",
  "euronews-business": "Euronews",
  "euronews-culture": "Euronews",
  "tweakers-tech": "Tweakers",
  "nu-tech": "NU.nl",
  "nu-sport": "NU.nl",
  "techcrunch-tech": "TechCrunch",
  "arstechnica-tech": "Ars Technica",
  "wired-tech": "WIRED",
};

export const DEFAULT_ALLOWED_KEYWORDS = [
  "سوري", // i18n-ignore
  "سوريا", // i18n-ignore
  "الجالية", // i18n-ignore
  "هولندا", // i18n-ignore
  "إقامة", // i18n-ignore
  "لجوء", // i18n-ignore
  "تجنيس", // i18n-ignore
  "بلدية", // i18n-ignore
  "ضرائب", // i18n-ignore
  "توسلاخن", // i18n-ignore
  "عمل", // i18n-ignore
  "سكن", // i18n-ignore
  "اندماج", // i18n-ignore
  "تعليم", // i18n-ignore
  "أوروبا", // i18n-ignore
  "تأمين صحي", // i18n-ignore
  "syrië",
  "syrisch",
  "syriër",
  "syrian",
  "syria",
  "nederland",
  "netherlands",
  "ind",
  "verblijfsvergunning",
  "inburgering",
  "belastingdienst",
  "toeslag",
  "gemeente",
  "asiel",
  "vluchteling",
  "woning",
  "huurtoeslag",
  "zorgtoeslag",
  "arbeidsmarkt",
] as const;

export function isRelevantNews(
  title: string,
  description: string = "",
  allowedKeywords: readonly string[] = DEFAULT_ALLOWED_KEYWORDS
): boolean {
  if (!allowedKeywords || allowedKeywords.length === 0) return true;
  const plainDesc = description.replace(/<[^>]+>/g, " ");
  const haystack = `${title} ${plainDesc}`.toLowerCase();
  return allowedKeywords.some((kw) => {
    const clean = String(kw || "").trim().toLowerCase();
    return clean.length > 0 && haystack.includes(clean);
  });
}

/**
 * Strict Syria-internal keyword check.
 * Returns true only when the article title/excerpt clearly refers to INTERNAL
 * Syrian affairs (Syria, its cities, governorates, or Syrian people).
 * Foreign/world news (e.g. Colombia, India, China, USA) is excluded even if
 * published by a Syrian outlet.
 */
export const SYRIA_INTERNAL_KEYWORDS = [
  "سوريا", // i18n-ignore
  "سورية", // i18n-ignore
  "السوري", // i18n-ignore
  "السورية", // i18n-ignore
  "السوريين", // i18n-ignore
  "دمشق", // i18n-ignore
  "ريف دمشق", // i18n-ignore
  "حلب", // i18n-ignore
  "حمص", // i18n-ignore
  "حماة", // i18n-ignore
  "اللاذقية", // i18n-ignore
  "طرطوس", // i18n-ignore
  "إدلب", // i18n-ignore
  "درعا", // i18n-ignore
  "السويداء", // i18n-ignore
  "دير الزور", // i18n-ignore
  "الحسكة", // i18n-ignore
  "الرقة", // i18n-ignore
  "القنيطرة", // i18n-ignore
  "القامشلي", // i18n-ignore
  "syrië",
  "syrisch",
  "syriër",
  "syrian",
  "syria",
] as const;

export function isSyriaInternalNews(
  title: string,
  description: string = ""
): boolean {
  const plainDesc = description.replace(/<[^>]+>/g, " ");
  const haystack = `${title} ${plainDesc}`.toLowerCase();
  return SYRIA_INTERNAL_KEYWORDS.some((kw) => {
    const clean = String(kw || "").trim().toLowerCase();
    return clean.length > 0 && haystack.includes(clean);
  });
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Appends a localized "Read full details" attribution link inside the article body
 * for external partner/general posts (respecting strict locale isolation).
 */
export function appendPartnerReadMoreLink(
  htmlBody: string,
  sourceUrl?: string | null,
  locale: string = "ar"
): string {
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) return htmlBody;
  if (htmlBody.includes(sourceUrl)) return htmlBody;

  const targetLocale = locale === "nl" || locale === "en" ? locale : "ar";
  const label = getApiMessage(targetLocale, "newsClassification.readFullDetails");

  const safeHref = escapeHtmlAttr(sourceUrl);
  return `${htmlBody}\n\n<p><a href="${safeHref}" target="_blank" rel="nofollow noopener noreferrer">${label}</a></p>`;
}

/**
 * Classifies synced sources into SGN community (`community`, no forced source label)
 * vs external partner/general news (`partner_general`, optional attribution label).
 */
export function resolveSyncedPostOrigin(
  sourceName: string | null | undefined,
  overrideNewsCategory?: PostNewsCategory,
  overrideSourceLabel?: string | null
): {
  newsCategory: PostNewsCategory;
  sourceLabel: string | null;
} {
  if (overrideNewsCategory) {
    return {
      newsCategory: overrideNewsCategory,
      sourceLabel: normalizeSourceLabel(overrideSourceLabel ?? PARTNER_SOURCE_LABELS[sourceName || ""] ?? null),
    };
  }
  if (!sourceName) {
    return { newsCategory: "community", sourceLabel: null };
  }
  const label = PARTNER_SOURCE_LABELS[sourceName];
  if (label) {
    return { newsCategory: "partner_general", sourceLabel: normalizeSourceLabel(overrideSourceLabel ?? label) };
  }
  return { newsCategory: "community", sourceLabel: normalizeSourceLabel(overrideSourceLabel ?? null) };
}
