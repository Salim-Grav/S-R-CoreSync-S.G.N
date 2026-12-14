-- 0016_feature_flags_directory_and_map.sql
-- إضافة علم "خريطة المراكز وأعضاء الجالية" (map) ضمن الخدمات المؤجلة (معطّل ومخفي افتراضياً)
-- يشمل: صفحة /map، دليل الأعضاء /members و /member/[id]، وخدمات الأعضاء المهنية /api/members/services

INSERT OR IGNORE INTO "feature_flags" (
  "id", "key", "name_ar", "name_nl", "name_en", "category", "is_enabled", "is_visible", "route_path", "api_prefix", "sort_order", "description", "created_at", "updated_at"
) VALUES (
  'ff_map', 'map', 'خريطة المراكز وأعضاء الجالية', 'Kaart & Ledenlijst', 'Centers Map & Members Directory', 'community', 0, 0, '/map', '/api/members/directory', 20, 'خريطة المراكز ودليل الأعضاء والخدمات المهنية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);
