const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

const SOURCE_LABEL_ALIASES: Record<string, { ar: string; en: string; nl: string }> = {
  "سانا": { ar: "سانا", en: "SANA", nl: "SANA" }, // i18n-ignore
  "sana": { ar: "سانا", en: "SANA", nl: "SANA" }, // i18n-ignore
  "تلفزيون سوريا": { ar: "تلفزيون سوريا", en: "Syria TV", nl: "Syria TV" }, // i18n-ignore
  "syria tv": { ar: "تلفزيون سوريا", en: "Syria TV", nl: "Syria TV" }, // i18n-ignore
};

/**
 * أسماء المصادر بيانات وليست نصوص واجهة. نُعيد تسمية عربية معروفة في الأقسام
 * اللاتينية، وأي مصدر عربي غير معروف يتحول إلى SGN بدل تسريب نص عربي.
 */
export function localizeSourceLabel(
  label: string | null | undefined,
  locale: string
): string | null {
  if (!label) return null;
  const trimmed = label.trim();
  if (!trimmed) return null;

  const alias = SOURCE_LABEL_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias[locale === "en" || locale === "nl" ? locale : "ar"];

  if ((locale === "en" || locale === "nl") && ARABIC_SCRIPT.test(trimmed)) {
    return "SGN";
  }
  return trimmed;
}
