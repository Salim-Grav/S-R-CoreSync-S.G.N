/**
 * عرض اسم الكاتب حسب اللغة.
 *
 * كل المقالات في قاعدة البيانات كاتبها «الإدارة» (وكذلك بعض التسميات العامة)،
 * وهي نصوص عربية. في `/en` و`/nl` لا يجوز ظهور أي حرف عربي، لذلك نترجم
 * التسميات العامة فقط. أسماء الأشخاص الحقيقية تبقى كما هي (اسم علم).
 */
const GENERIC_AUTHOR_NAMES: Record<string, { en: string; nl: string }> = {
  "الإدارة": { en: "Administration", nl: "Bestuur" }, // i18n-ignore
  "الجالية السورية": { en: "Syrian Community", nl: "Syrische gemeenschap" }, // i18n-ignore
  "الجالية السورية في هولندا": { en: "Syrian Community in the Netherlands", nl: "Syrische gemeenschap in Nederland" }, // i18n-ignore
  "فريق التحرير": { en: "Editorial Team", nl: "Redactie" }, // i18n-ignore
  "المحرر": { en: "Editor", nl: "Redacteur" }, // i18n-ignore
  "محرر": { en: "Editor", nl: "Redacteur" }, // i18n-ignore
  "النظام": { en: "System", nl: "Systeem" }, // i18n-ignore
};

export function localizeAuthor(name: string | null | undefined, locale: string): string {
  const value = (name || "").trim();
  if (!value) return "";
  if (locale === "ar") return value;
  const entry = GENERIC_AUTHOR_NAMES[value];
  if (!entry) return value;
  return locale === "nl" ? entry.nl : entry.en;
}

/** اسم الكاتب الافتراضي عند غياب كاتب للمقال. */
export function defaultAuthor(locale: string): string {
  return localizeAuthor("الجالية السورية", locale); // i18n-ignore
}
