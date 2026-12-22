-- 0015_seven_offices_proposals_partners.sql
-- 1) تحديث organizational_units لدعم الهيكلة المرنة للمكاتب السبعة (parentId + subTabs)
-- 2) إنشاء جدول work_proposals لخطط العمل المعزولة لكل مكتب ومراجعة رئيس مجلس الإدارة
-- 3) إنشاء جدول partner_organizations لبوابة تسجيل المنظمات الشريكة المرخصة

ALTER TABLE "organizational_units" ADD COLUMN "parentId" TEXT;
ALTER TABLE "organizational_units" ADD COLUMN "subTabs" TEXT NOT NULL DEFAULT '[]';

-- تأكيد وجود المكاتب السبعة المعتمدة
INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_board_chair', 'board_chair', 'governing', 'مكتب رئاسة مجلس الإدارة', 'Voorzitter Raad van Bestuur', 'Board Chair Office', 'القيادة العليا واعتماد خطط العمل والمقترحات والقرارات الاستراتيجية.', '[]', '[]', 'Crown', 1, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_secretariat_finance', 'secretariat_finance', 'executive', 'مكتب أمانة السر والمالية', 'Secretariaat & Financiën', 'Secretariat & Finance Office', 'أمانة السر والمحاضر والأرشيف، والصندوق والمحاسبة والاشتراكات مع فصل صلاحيات التبويبين.', '["أمانة السر","المالية والمحاسبة"]', '["secretariat","finance"]', 'Wallet', 2, 'dept_finance', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_media', 'media', 'executive', 'مكتب الإعلام', 'Mediabureau', 'Media Office', 'إدارة الموقع الإلكتروني والمنصات الإعلامية ونشر الأخبار والتقارير.', '["الموقع والمنصات","التحرير والبيانات"]', '[]', 'Megaphone', 3, 'dept_media', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_public_relations', 'public_relations', 'executive', 'مكتب العلاقات العامة', 'Bureau Public Relations', 'Public Relations Office', 'التنسيق مع البلديات والمنظمات الشريكة وإدارة الشراكات المحلية.', '["البلديات والمنظمات","الشراكات"]', '[]', 'Handshake', 4, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_women', 'women_office', 'executive', 'مكتب المرأة', 'Vrouwenbureau', 'Women Office', 'تمكين المرأة السورية، البرامج الأسرية والاجتماعية، ودعم المبادرات النسائية.', '["التمكين الأسري","المبادرات المجتمعية"]', '[]', 'Heart', 5, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_tech', 'tech', 'executive', 'المكتب التقني', 'Technologiebureau', 'Technical Office', 'إدارة المنصة الرقمية وقواعد البيانات والأمن السيبراني والدعم التقني.', '["المنصة والبيانات","الأمن السيبراني"]', '[]', 'Cpu', 6, 'dept_tech', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_activities_youth', 'activities_youth', 'executive', 'مكتب النشاطات والشباب', 'Bureau Activiteiten & Jeugd', 'Activities & Youth Office', 'تنظيم الفعاليات والأنشطة الشبابية والرياضية والثقافية — قابل للفصل إلى مكتبين من لوحة الإدارة.', '["الأنشطة والفعاليات","الشباب والرياضة"]', '["activities","youth"]', 'CalendarHeart', 7, 'dept_events', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS "work_proposals" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "unit_id" TEXT NOT NULL,
  "author_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "details" TEXT,
  "budget_estimate" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "chairman_comment" TEXT,
  "reviewed_by_id" TEXT,
  "reviewed_at" DATETIME,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "work_proposals_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "organizational_units" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "work_proposals_unit_id_status_idx" ON "work_proposals"("unit_id", "status");
CREATE INDEX IF NOT EXISTS "work_proposals_author_id_created_at_idx" ON "work_proposals"("author_id", "created_at");

CREATE TABLE IF NOT EXISTS "partner_organizations" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "org_name" TEXT NOT NULL,
  "kvk_number" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "province" TEXT NOT NULL,
  "cooperation_plan" TEXT NOT NULL,
  "contact_email" TEXT NOT NULL,
  "contact_phone" TEXT,
  "website" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reviewed_by_id" TEXT,
  "reviewed_at" DATETIME,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "partner_organizations_status_created_at_idx" ON "partner_organizations"("status", "created_at");
CREATE INDEX IF NOT EXISTS "partner_organizations_kvk_number_idx" ON "partner_organizations"("kvk_number");
