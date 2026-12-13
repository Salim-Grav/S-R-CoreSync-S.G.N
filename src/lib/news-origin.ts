export const POST_NEWS_CATEGORIES = ["community", "partner_general"] as const;
export type PostNewsCategory = (typeof POST_NEWS_CATEGORIES)[number];

export function normalizePostNewsCategory(value: unknown): PostNewsCategory {
  return value === "partner_general" ? "partner_general" : "community";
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

/**
 * Classifies synced sources into SGN community (`community`, no forced source label)
 * vs external partner/general news (`partner_general`, optional attribution label).
 */
export function resolveSyncedPostOrigin(sourceName: string | null | undefined): {
  newsCategory: PostNewsCategory;
  sourceLabel: string | null;
} {
  if (!sourceName) {
    return { newsCategory: "community", sourceLabel: null };
  }
  const label = PARTNER_SOURCE_LABELS[sourceName];
  if (label) {
    return { newsCategory: "partner_general", sourceLabel: label };
  }
  return { newsCategory: "community", sourceLabel: null };
}
