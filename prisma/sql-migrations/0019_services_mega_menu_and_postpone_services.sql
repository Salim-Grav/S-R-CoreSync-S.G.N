-- 0019_services_mega_menu_and_postpone_services.sql
-- 1) المفتاح الرئيسي لقائمة «كافة الخدمات والميزات» (services_mega_menu) — مغلق ومخفي افتراضياً.
--    عند تفعيله من لوحة التحكم تعود القائمة الشاملة وصفحة /services للظهور بلا أي تعديل كود.
-- 2) إيقاف وإخفاء الخدمات التي كانت منشورة في الإطلاق الأول (التكافل، بطاقة العضوية، الخصومات،
--    التحقق من البطاقة، الخطط والعضويات) ليبقى في الواجهة العامة فقط:
--    مواقيت الصلاة + دليل الطوارئ (SOS)، وتُدار بطاقات العضوية والتحقق من داخل لوحة التحكم.

INSERT OR IGNORE INTO "feature_flags" (
  "id", "key", "name_ar", "name_nl", "name_en", "category", "is_enabled", "is_visible", "route_path", "api_prefix", "sort_order", "description", "created_at", "updated_at"
) VALUES (
  'ff_services_mega_menu', 'services_mega_menu', 'قائمة كافة الخدمات والميزات', 'Menu Diensten & Tools', 'Services & Tools Mega Menu', 'community', 0, 0, '/services', NULL, 22, 'المفتاح الرئيسي لقائمة كافة الخدمات والميزات وصفحة /services — مغلق حتى الإطلاق الرسمي.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

UPDATE "feature_flags"
SET "is_enabled" = 0, "is_visible" = 0, "updated_at" = CURRENT_TIMESTAMP
WHERE "key" IN ('solidarity', 'membership_card', 'discounts', 'verify_card', 'pricing');
