/**
 * عرض اسم الكاتب حسب اللغة — نسخة الموبايل المطابقة لـ `src/lib/author-name.ts`.
 *
 * المقالات في قاعدة البيانات كاتبها «الإدارة» وغيرها من التسميات العامة،
 * وفي /en و/nl يجب ألا يظهر أي حرف عربي.
 */
const GENERIC_AUTHOR_NAMES: Record<string, { en: string; nl: string }> = {
  "الإدارة": { en: "Administration", nl: "Bestuur" },
  "الجالية السورية": { en: "Syrian Community", nl: "Syrische gemeenschap" },
  "الجالية السورية في هولندا": { en: "Syrian Community in the Netherlands", nl: "Syrische gemeenschap in Nederland" },
  "فريق التحرير": { en: "Editorial Team", nl: "Redactie" },
  "المحرر": { en: "Editor", nl: "Redacteur" },
  "محرر": { en: "Editor", nl: "Redacteur" },
  "النظام": { en: "System", nl: "Systeem" },
};

export function localizeAuthor(name: string | null | undefined, locale: string): string {
  const value = (name || "").trim();
  if (!value) return "";
  if (locale === "ar") return value;
  const entry = GENERIC_AUTHOR_NAMES[value];
  if (!entry) return value;
  return locale === "nl" ? entry.nl : entry.en;
}
