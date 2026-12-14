-- 0017_feature_flag_emergency.sql
-- إضافة علم "دليل الطوارئ (SOS)" كخدمة إنسانية نشطة وظاهرة ومجانية،
-- مع إمكانية إيقافها/إخفائها من لوحة التحكم مثل بقية الخدمات.

INSERT OR IGNORE INTO "feature_flags" (
  "id", "key", "name_ar", "name_nl", "name_en", "category", "is_enabled", "is_visible", "route_path", "api_prefix", "sort_order", "description", "created_at", "updated_at"
) VALUES (
  'ff_emergency', 'emergency', 'دليل الطوارئ (SOS)', 'Noodhulp & SOS-gids', 'Emergency Directory (SOS)', 'active_core', 1, 1, '/emergency', '/api/emergency', 21, 'أرقام الطوارئ والخدمات الإنسانية العاجلة — خدمة مجانية مفتوحة للجميع.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);
