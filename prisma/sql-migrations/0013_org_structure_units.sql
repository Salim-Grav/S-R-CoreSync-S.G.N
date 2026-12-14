-- 0013_org_structure_units.sql
-- الهيكل التنظيمي: 3 هيئات قيادية/رقابية + 8 مكاتب تنفيذية (إجمالي 11 وحدة)
--   organizational_units : الوحدات التنظيمية (الاسم، الدور، اللجان الفرعية، الترتيب)
--   unit_assignments     : تعيين مستخدم/عضو أو متقدم/متطوع في وحدة بمنصب وصلاحيات تفصيلية
--   WorkPlan.unitId      : ربط خطط العمل بالوحدة التنظيمية
--   Task.unitId / assignmentId : ربط المهام بالوحدة وبالتعيين (لإسنادها لمن ليس له حساب أيضًا)
-- البذرة idempotent عبر INSERT OR IGNORE (نفس بيانات src/lib/organization-units.seed.json).

CREATE TABLE IF NOT EXISTS "organizational_units" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "nameAr" TEXT NOT NULL,
  "nameNl" TEXT,
  "nameEn" TEXT,
  "descriptionAr" TEXT NOT NULL,
  "subCommittees" TEXT NOT NULL DEFAULT '[]',
  "icon" TEXT,
  "displayOrder" INTEGER NOT NULL DEFAULT 1,
  "departmentId" TEXT,
  "isActive" INTEGER NOT NULL DEFAULT 1,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "organizational_units_code_key" ON "organizational_units"("code");
CREATE INDEX IF NOT EXISTS "organizational_units_kind_displayOrder_idx" ON "organizational_units"("kind", "displayOrder");

CREATE TABLE IF NOT EXISTS "unit_assignments" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "unitId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "userId" TEXT,
  "memberId" TEXT,
  "volunteerId" TEXT,
  "position" TEXT NOT NULL,
  "title" TEXT,
  "permissions" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'active',
  "notes" TEXT,
  "assignedById" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "unit_assignments_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "organizational_units" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "unit_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "unit_assignments_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "unit_assignments_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "unit_assignments_unitId_targetType_targetId_key" ON "unit_assignments"("unitId", "targetType", "targetId");
CREATE INDEX IF NOT EXISTS "unit_assignments_unitId_status_idx" ON "unit_assignments"("unitId", "status");
CREATE INDEX IF NOT EXISTS "unit_assignments_userId_idx" ON "unit_assignments"("userId");
CREATE INDEX IF NOT EXISTS "unit_assignments_memberId_idx" ON "unit_assignments"("memberId");
CREATE INDEX IF NOT EXISTS "unit_assignments_volunteerId_idx" ON "unit_assignments"("volunteerId");

ALTER TABLE "WorkPlan" ADD COLUMN "unitId" TEXT REFERENCES "organizational_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "WorkPlan_unitId_status_idx" ON "WorkPlan"("unitId", "status");

ALTER TABLE "Task" ADD COLUMN "unitId" TEXT REFERENCES "organizational_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD COLUMN "assignmentId" TEXT REFERENCES "unit_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "Task_unitId_status_idx" ON "Task"("unitId", "status");
CREATE INDEX IF NOT EXISTS "Task_assignmentId_idx" ON "Task"("assignmentId");

-- مكتب رجال الأعمال يحتاج مكتبًا إرثيًا لخطط العمل (Department)
INSERT OR IGNORE INTO "Department" ("id", "nameAr", "nameNl", "nameEn", "slug", "createdAt")
VALUES ('dept_business', 'مكتب رجال الأعمال', 'Zaken & Ondernemers', 'Business Office', 'business', CURRENT_TIMESTAMP);

-- بذرة الوحدات التنظيمية الـ11 (الأسماء والأدوار واللجان الفرعية كما هي في seed JSON)
INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_board_chair', 'board_chair', 'governing', 'رئاسة مجلس الإدارة', 'Voorzitter Raad van Bestuur', 'Board Chair', 'الهيئة القيادية العليا: الاعتماد النهائي للقرارات والخطط الاستراتيجية، والإشراف الشامل على كافة المكاتب.', '[]', 'Crown', 1, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_internal_audit', 'internal_audit', 'governing', 'لجنة الرقابة الداخلية', 'Interne Auditcommissie', 'Internal Audit Committee', 'هيئة رقابية مستقلة (3 أعضاء منتخبين): صلاحية الاطلاع والتدقيق (Read & Audit) على سير عمل المكاتب والتقارير المالية والالتزام بالنظام الداخلي دون تدخل تنفيذي.', '[]', 'ShieldCheck', 2, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_advisory_council', 'advisory_council', 'governing', 'المجلس الاستشاري', 'Adviesraad', 'Advisory Council', 'هيئة استشارية: مراجعة الخطط والمبادرات وتقديم التوصيات القانونية والتنظيمية لمجلس الإدارة.', '[]', 'Scale', 3, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_secretariat', 'secretariat', 'executive', 'مكتب الأمانة العامة', 'Algemeen Secretariaat', 'General Secretariat', 'أمانة السر، لجنة التنظيم والتخطيط، لجنة الشؤون القانونية، قبول طلبات الانتساب والتطوع، وإدارة المحاضر والأرشيف.', '["أمانة السر","لجنة التنظيم والتخطيط","لجنة الشؤون القانونية"]', 'FileText', 4, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_tech', 'tech', 'executive', 'مكتب التقانة', 'Technologiebureau', 'Technology Office', 'إدارة الموقع الإلكتروني ولوحة التحكم، إدارة قواعد البيانات والإحصائيات، الأمن السيبراني، والدعم الفني للأعضاء.', '["إدارة الموقع الإلكتروني ولوحة التحكم","إدارة قواعد البيانات والإحصائيات","الأمن السيبراني","الدعم الفني للأعضاء"]', 'Cpu', 5, 'dept_tech', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_finance', 'finance', 'executive', 'المكتب المالي', 'Financieel Bureau', 'Finance Office', 'الصندوق والمحاسبة، إدارة رسوم الانتساب والاشتراكات السنوية، تسجيل التبرعات، وتفعيل تجديد العضويات.', '["الصندوق والمحاسبة","إدارة رسوم الانتساب والاشتراكات السنوية","تسجيل التبرعات","تفعيل تجديد العضويات"]', 'Wallet', 6, 'dept_finance', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_media', 'media', 'executive', 'المكتب الإعلامي', 'Mediabureau', 'Media Office', 'لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي، نشر أخبار الجالية، إدارة معرض الصور الخاص بالفعاليات، وتحرير البيانات الصحفية.', '["لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي","نشر أخبار الجالية","إدارة معرض الصور الخاص بالفعاليات","تحرير البيانات الصحفية"]', 'Megaphone', 7, 'dept_media', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_public_relations', 'public_relations', 'executive', 'مكتب العلاقات العامة', 'Bureau Public Relations', 'Public Relations Office', 'لجنة منظمات المجتمع المدني، التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)، وإدارة الشراكات المحلية في المقاطعات.', '["لجنة منظمات المجتمع المدني","التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)","إدارة الشراكات المحلية في المقاطعات"]', 'Handshake', 8, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_external_relations', 'external_relations', 'executive', 'مكتب العلاقات الخارجية', 'Bureau Externe Betrekkingen', 'External Relations Office', 'لجنة الارتباط بالوطن الأم ولجنة الجاليات، التواصل مع الجهات الأوروبية والدولية، والتنسيق مع الجاليات السورية في أوروبا.', '["لجنة الارتباط بالوطن الأم","لجنة الجاليات","التواصل مع الجهات الأوروبية والدولية","التنسيق مع الجاليات السورية في أوروبا"]', 'Globe2', 9, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_activities', 'activities', 'executive', 'مكتب النشاطات', 'Bureau Activiteiten', 'Activities Office', 'لجنة المرأة والمجتمع ولجنة الشباب والتنمية، تنظيم الفعاليات الثقافية والاجتماعية، شؤون الطلاب والتعليم، ومبادرات الصحة والدعم النفسي.', '["لجنة المرأة والمجتمع","لجنة الشباب والتنمية","تنظيم الفعاليات الثقافية والاجتماعية","شؤون الطلاب والتعليم","مبادرات الصحة والدعم النفسي"]', 'CalendarHeart', 10, 'dept_events', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('unit_business', 'business', 'executive', 'مكتب رجال الأعمال', 'Bureau Ondernemers', 'Business Office', 'لجنة المؤتمرات والمعارض ولجنة الإغاثة، دعم رواد الأعمال والمشاريع الاقتصادية، وإدارة المشاريع التنموية.', '["لجنة المؤتمرات والمعارض","لجنة الإغاثة","دعم رواد الأعمال والمشاريع الاقتصادية","إدارة المشاريع التنموية"]', 'Briefcase', 11, 'dept_business', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
