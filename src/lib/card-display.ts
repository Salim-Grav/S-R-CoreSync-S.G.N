/**
 * أدوات عرض بطاقة العضوية الصالحة للاستخدام في مكوّنات المتصفح (بدون أي اعتماديات خادم مثل crypto).
 * تُستخدم في صفحة بطاقتي، صفحة البطاقة العامة، وبوابة التحقق.
 */

export type CardDisplayStatus = "active" | "suspended" | "expired";

/** القيم المخزنة في قاعدة البيانات لأنواع العضوية (تُعرض للمستخدم مترجمة عبر cardTypeMessageKey). */
export const CARD_TYPE_VALUES = ["مؤسس", "عادي", "فخري", "شرف"] as const; // i18n-ignore

/** يحوّل تاريخاً قادماً من الـ API (ISO أو Date) إلى YYYY-MM-DD بأرقام غربية. */
export function formatCardDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** يعيد الحالة الفعلية للبطاقة: التجميد اليدوي يتقدّم، ثم انتهاء تاريخ الصلاحية. */
export function computeCardDisplayStatus(
  cardStatus: string | null | undefined,
  expiryDate: string | Date | null | undefined,
  now: Date = new Date()
): CardDisplayStatus {
  if (cardStatus === "suspended") return "suspended";
  if (cardStatus === "expired") return "expired";
  if (expiryDate) {
    const exp = expiryDate instanceof Date ? expiryDate : new Date(expiryDate);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime()) {
      return "expired";
    }
  }
  return "active";
}

/** رابط صفحة التحقق العام الذي يرمّزه QR البطاقة. */
export function buildCardVerifyUrl(siteUrl: string, locale: string, code: string): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}/${locale}/verify-card?code=${encodeURIComponent(code)}`;
}

/**
 * رابط مسار توليد رمز QR محلياً على خادم التطبيق (لا يُرسل رمز التحقق إلى أي طرف ثالث).
 * المسار يبني رابط التحقق بنفسه من `code` و`locale` ويُرجع صورة SVG.
 */
export function buildCardQrImageUrl(verifyCode: string, locale: string): string {
  return `/api/membership-cards/qr?code=${encodeURIComponent(verifyCode)}&locale=${encodeURIComponent(locale)}`;
}

const TYPE_KEY_BY_VALUE: Record<string, "typeFounder" | "typeRegular" | "typeHonorary" | "typeHonor"> = {
  "مؤسس": "typeFounder", // i18n-ignore
  founder: "typeFounder",
  "عادي": "typeRegular", // i18n-ignore
  regular: "typeRegular",
  standard: "typeRegular",
  normal: "typeRegular",
  "فخري": "typeHonorary", // i18n-ignore
  honorary: "typeHonorary",
  "شرف": "typeHonor", // i18n-ignore
  honor: "typeHonor",
  honorable: "typeHonor",
};

export type CardTypeMessageKey = "typeFounder" | "typeRegular" | "typeHonorary" | "typeHonor";

/** يربط قيمة نوع العضوية المخزنة في قاعدة البيانات بمفتاح الترجمة المناسب. */
export function cardTypeMessageKey(value: string | null | undefined): CardTypeMessageKey {
  if (!value) return "typeRegular";
  const trimmed = value.trim();
  return TYPE_KEY_BY_VALUE[trimmed] ?? TYPE_KEY_BY_VALUE[trimmed.toLowerCase()] ?? "typeRegular";
}
