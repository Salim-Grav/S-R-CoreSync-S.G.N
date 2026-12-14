-- 0014_feature_flags_and_membership_cards.sql
-- 1) جدول مفاتيح تفعيل وإخفاء الخدمات (feature_flags) للتحكم من لوحة الإدارة دون حذف أي كود
-- 2) جدول بطاقات العضوية الرقمية (membership_cards) المرتبطة بجدول الأعضاء (Member)

CREATE TABLE IF NOT EXISTS "feature_flags" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_nl" TEXT,
  "name_en" TEXT,
  "category" TEXT NOT NULL DEFAULT 'service',
  "is_enabled" INTEGER NOT NULL DEFAULT 0,
  "is_visible" INTEGER NOT NULL DEFAULT 0,
  "route_path" TEXT,
  "api_prefix" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "description" TEXT,
  "updated_by" TEXT,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "feature_flags_key_key" ON "feature_flags"("key");
CREATE INDEX IF NOT EXISTS "feature_flags_is_enabled_is_visible_idx" ON "feature_flags"("is_enabled", "is_visible");
CREATE INDEX IF NOT EXISTS "feature_flags_category_sort_order_idx" ON "feature_flags"("category", "sort_order");

CREATE TABLE IF NOT EXISTS "membership_cards" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "member_id" TEXT NOT NULL,
  "card_number" TEXT NOT NULL,
  "qr_token" TEXT NOT NULL,
  "issue_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiry_date" DATETIME NOT NULL,
  "membership_type" TEXT NOT NULL DEFAULT 'عادي',
  "card_status" TEXT NOT NULL DEFAULT 'active',
  "issued_by" TEXT,
  "notes" TEXT,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "membership_cards_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "membership_cards_member_id_key" ON "membership_cards"("member_id");
CREATE UNIQUE INDEX IF NOT EXISTS "membership_cards_card_number_key" ON "membership_cards"("card_number");
CREATE UNIQUE INDEX IF NOT EXISTS "membership_cards_qr_token_key" ON "membership_cards"("qr_token");
CREATE INDEX IF NOT EXISTS "membership_cards_card_status_expiry_date_idx" ON "membership_cards"("card_status", "expiry_date");

-- البذرة الأولية لمفاتيح الخدمات:
-- مُفعَّل وظاهر فقط (6 خدمات): مواقيت الصلاة، صندوق التكافل، بطاقة العضوية، شبكة الخصومات، التحقق من البطاقة، الخطط والعضويات
-- معطَّل ومخفي (13 خدمة مؤجلة لحين توقيع عقود الشركاء)
INSERT OR IGNORE INTO "feature_flags" (
  "id", "key", "name_ar", "name_nl", "name_en", "category", "is_enabled", "is_visible", "route_path", "api_prefix", "sort_order", "description", "created_at", "updated_at"
) VALUES
  ('ff_prayers', 'prayers', 'مواقيت الصلاة', 'Gebedstijden', 'Prayer Times', 'active_core', 1, 1, '/prayers', '/api/prayers', 1, 'خدمة مجانية بالكامل ومفتوحة للجميع دون تسجيل دخول.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_solidarity', 'solidarity', 'صندوق التكافل والإغاثة', 'Solidariteitsfonds (ANBI)', 'Solidarity & Relief Fund', 'active_core', 1, 1, '/solidarity', '/api/donate', 2, 'صندوق التكافل الاجتماعي والإغاثة الإنسانية المعتمد.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_membership_card', 'membership_card', 'بطاقة العضوية والخصومات الرقمية', 'Digitale Lidmaatschapspas', 'Digital Membership Card', 'active_core', 1, 1, '/membership-card', '/api/membership-cards', 3, 'إصدار وعرض البطاقة الرقمية لأعضاء الجالية مع رمز QR.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_discounts', 'discounts', 'شبكة الخصومات', 'Korting Netwerk', 'Discounts Network', 'active_core', 1, 1, '/services/discounts', '/api/partners', 4, 'دليل العروض والخصومات المعتمدة لدى شركاء الجالية.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_verify_card', 'verify_card', 'التحقق من بطاقة العضوية', 'Lidmaatschapspas Verificatie', 'Membership Card Verification', 'active_core', 1, 1, '/verify-card', '/api/membership-cards/verify', 5, 'بوابة الشركاء والزوار للتحقق الفوري عبر QR أو رقم البطاقة.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_pricing', 'pricing', 'الخطط والعضويات', 'Lidmaatschap & Plannen', 'Membership Plans', 'active_core', 1, 1, '/pricing', '/api/payments', 6, 'باقات الانتساب والعضويات الداعمة والسنوية.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),

  ('ff_brief_scanner', 'brief_scanner', 'قارئ ومترجم الرسائل الرسمية (AI)', 'Brieven Scanner (AI)', 'Official Letter Scanner (AI)', 'smart_tools', 0, 0, '/services/brief-scanner', '/api/ai/scan-letter', 7, 'قراءة وترجمة الرسائل الرسمية بالذكاء الاصطناعي — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_cv_builder', 'cv_builder', 'صانع السيرة الذاتية والرسائل', 'CV & Motivatiebrief Maker', 'CV & Motivation Letter Builder', 'smart_tools', 0, 0, '/services/cv-builder', NULL, 8, 'إنشاء السيرة الذاتية الهولندية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_inburgering', 'inburgering', 'بوابة التحضير للاندماج (KNM)', 'Inburgering & KNM Portaal', 'Inburgering & KNM Hub', 'smart_tools', 0, 0, '/inburgering', '/api/inburgering', 9, 'اختبارات وتدريبات الاندماج والجنسية الهولندية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_jobs', 'jobs', 'منصة الوظائف والتدريب المهني', 'Vacatures & Stages', 'Jobs & Internships', 'smart_tools', 0, 0, '/jobs', '/api/jobs', 10, 'فرص العمل والتدريب المهني — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_toeslagen_calculator', 'toeslagen_calculator', 'حاسبة المساعدات الحكومية (Toeslagen)', 'Toeslagen Calculator', 'Toeslagen Calculator', 'smart_tools', 0, 0, '/services/toeslagen-calculator', NULL, 11, 'حساب الإعانات الحكومية الهولندية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_spreekuur', 'spreekuur', 'الاستشارات القانونية والاجتماعية (Spreekuur)', 'Spreekuur Consultaties', 'Spreekuur Consultations', 'smart_tools', 0, 0, '/spreekuur', NULL, 12, 'مواعيد الاستشارات القانونية والاجتماعية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_zzp', 'zzp', 'دليل رواد الأعمال ومولّد الفواتير (ZZP)', 'ZZP & Factuur Hub', 'ZZP & Invoice Hub', 'economic', 0, 0, '/services/zzp', NULL, 13, 'خدمات المستقلين وإصدار الفواتير — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_besparen', 'besparen', 'المشتريات الجماعية وحاسبة التوفير', 'Bespaar & Collectief Inkopen', 'Group Purchasing & Savings', 'economic', 0, 0, '/services/besparen', '/api/collective-deals', 14, 'مشتريات جماعية وتخفيضات الطاقة والتأمين — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_bazaar', 'bazaar', 'سوق الأسر المنتجة والمأكولات', 'Thuiskeukens & Bazaar', 'Home Producers Bazaar', 'economic', 0, 0, '/services/bazaar', '/api/bazaar', 15, 'منصة الأسر المنتجة والمأكولات المنزلية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_b2b', 'b2b', 'شبكة التجارة البينية والجملة (B2B)', 'B2B Groothandel Netwerk', 'B2B Wholesale Network', 'economic', 0, 0, '/services/b2b', '/api/suppliers', 16, 'ربط المتاجر والمطاعم بالموردين — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_academy', 'academy', 'أكاديمية التدريب المهني (VCA / HACCP)', 'Vakacademie & Certificaten', 'VCA & HACCP Academy', 'economic', 0, 0, '/services/academy', '/api/courses', 17, 'دورات وشهادات السلامة المهنية والضيافة — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_cashback', 'cashback', 'برنامج الاسترداد النقدي (Cashback)', 'Cashback Programma', 'Cashback Rewards', 'economic', 0, 0, '/services/cashback', NULL, 18, 'استرداد نقدي لدى شركاء الجالية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ff_marktplaats', 'marktplaats', 'سوق الجالية والأثاث المجاني', 'Gratis Meubels & Marktplaats', 'Community Free Furniture Markt', 'community', 0, 0, '/marktplaats', '/api/marketplace', 19, 'تبرع وتبادل الأثاث المجاني بين أبناء الجالية — قيد التفعيل قريباً.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
