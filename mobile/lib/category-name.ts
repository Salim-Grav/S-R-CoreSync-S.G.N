/**
 * أسماء التصنيفات المخزّنة في قاعدة البيانات عربية دائماً (مثل «أخبار الجالية»).
 * واجهة الويب تُعرّبها في `src/lib/language-guard.ts`، وهذا مقابل الموبايل حتى لا
 * يظهر نص عربي داخل التطبيق في الوضعين الإنجليزي والهولندي.
 *
 * الاستخدام:
 *   const key = categoryI18nKey(post.category);
 *   <Text>{key ? t(key) : post.category}</Text>
 */

/** قيمة التصنيف المخزّنة (عربية) ← مفتاح الترجمة في `mobile/i18n/*`. */
const CATEGORY_I18N_KEYS: Record<string, string> = {
  "أخبار الجالية": "categories.communityNews",
  "أخبار سوريا": "categories.syriaNews",
  "أخبار هولندا": "categories.netherlandsNews",
  "أخبار أوروبا": "categories.europeNews",
  "اقتصاد": "categories.economy",
  "اقتصاد وأعمال": "categories.economy",
  "ثقافيات": "categories.cultureEuronews",
  "ثقافة وفن": "categories.culture",
  "خدمات": "categories.services",
  "عمل إنساني": "categories.humanitarian",
  "رياضة": "categories.sports",
  "تكنولوجيا": "categories.tech",
  "فيديوهات": "categories.videos",
};

export function categoryI18nKey(category?: string | null): string | null {
  const value = (category || "").trim();
  if (!value) return null;
  return CATEGORY_I18N_KEYS[value] || null;
}
