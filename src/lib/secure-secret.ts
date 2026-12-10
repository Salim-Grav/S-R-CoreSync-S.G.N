import { timingSafeEqual } from "crypto";

/**
 * مقارنة سرّين آمنة زمنياً (timingSafeEqual) لمقاومة هجمات استنتاج الثغرة من فروق التوقيت.
 * مناسبة لأي سرّ (CRON_SECRET, SGN_ADMIN_SECRET, ...).
 */
export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
