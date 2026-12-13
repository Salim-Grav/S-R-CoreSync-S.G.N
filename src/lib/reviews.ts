/**
 * قواعد التقييمات النقية (بلا قاعدة بيانات) — تُختبَر مباشرة.
 *
 * Rating كان يُقبل كما هو من العميل (٩٩٩٩ / سالب / NaN) فيفسد معدّل الخدمة.
 */

export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_COMMENT_LENGTH = 1000;

/** يقبل رقماً أو نصاً رقمياً، ويشترط عدداً صحيحاً بين ١ و ٥. يعيد null عند الرفض. */
export function normalizeRating(raw: unknown): number | null {
  if (typeof raw === "number" && !Number.isFinite(raw)) return null;
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? "").trim(), 10);
  if (!Number.isInteger(n) || n < MIN_RATING || n > MAX_RATING) return null;
  return n;
}

/** ينظّف نص التقييم ويقصّه؛ يعيد null إذا صار فارغاً. */
export function normalizeComment(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, MAX_COMMENT_LENGTH) : null;
}

/** هل النص أطول من الحد المسموح؟ (للرفض الصريح بدل القصّ الصامت) */
export function isCommentTooLong(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim().length > MAX_COMMENT_LENGTH;
}
