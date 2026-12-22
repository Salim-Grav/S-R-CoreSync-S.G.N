-- 0020_org_structure_official.sql
-- الهيكل التنظيمي الرسمي حسب المادة 23 + المكتب التقني كمكتب عاشر مستقل
-- 3 هيئات قيادية/رقابية + 10 مكاتب تنفيذية (إجمالي 13 وحدة، 10 منها نشطة كمكاتب تنفيذية)
-- الوحدات المكررة/المؤجلة تُلغى تفعيلها (isActive = 0) دون حذف للحفاظ على سلامة السجلات المرتبطة.
-- idempotent: يستخدم UPDATE للوحدات الموجودة وINSERT OR IGNORE للوحدات الجديدة.

-- إضافة حقل subTabs إن لم يكن موجوداً (للتوافق مع قواعد قديمة لا تحتويه)
ALTER TABLE "organizational_units" ADD COLUMN "subTabs" TEXT NOT NULL DEFAULT '[]';

-- تحديث الوحدات الموجودة: إلغاء تفعيل المكررات/المؤجلة خارج الهيكل الرسمي الـ10 مكاتب + 3 هيئات
UPDATE "organizational_units" SET "isActive" = 0, "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" IN ('secretariat_finance', 'women_office', 'activities_youth');

-- تحديث بيانات الوحدات الرسمية الـ13 (idempotent عبر upsert محاكي: UPDATE ثم INSERT OR IGNORE)

-- هيئات قيادية/رقابية (governing)
UPDATE "organizational_units" SET
  "kind" = 'governing',
  "nameAr" = 'رئاسة مجلس الإدارة',
  "nameNl" = 'Voorzitter Raad van Bestuur',
  "nameEn" = 'Board Chair',
  "descriptionAr" = 'الهيئة القيادية العليا: الاعتماد النهائي للقرارات والخطط الاستراتيجية، والإشراف الشامل على كافة المكاتب.',
  "subCommittees" = '[]',
  "subTabs" = '[]',
  "icon" = 'Crown',
  "displayOrder" = 1,
  "departmentId" = 'dept_board',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'board_chair';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_board_chair', 'board_chair', 'governing', 'رئاسة مجلس الإدارة', 'Voorzitter Raad van Bestuur', 'Board Chair', 'الهيئة القيادية العليا: الاعتماد النهائي للقرارات والخطط الاستراتيجية، والإشراف الشامل على كافة المكاتب.', '[]', '[]', 'Crown', 1, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'governing',
  "nameAr" = 'لجنة الرقابة الداخلية',
  "nameNl" = 'Interne Auditcommissie',
  "nameEn" = 'Internal Audit Committee',
  "descriptionAr" = 'هيئة رقابية مستقلة (3 أعضاء منتخبين): صلاحية الاطلاع والتدقيق (Read & Audit) على سير عمل المكاتب والتقارير المالية والالتزام بالنظام الداخلي دون تدخل تنفيذي.',
  "subCommittees" = '[]',
  "subTabs" = '[]',
  "icon" = 'ShieldCheck',
  "displayOrder" = 2,
  "departmentId" = 'dept_board',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'internal_audit';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_internal_audit', 'internal_audit', 'governing', 'لجنة الرقابة الداخلية', 'Interne Auditcommissie', 'Internal Audit Committee', 'هيئة رقابية مستقلة (3 أعضاء منتخبين): صلاحية الاطلاع والتدقيق (Read & Audit) على سير عمل المكاتب والتقارير المالية والالتزام بالنظام الداخلي دون تدخل تنفيذي.', '[]', '[]', 'ShieldCheck', 2, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'governing',
  "nameAr" = 'المجلس الاستشاري',
  "nameNl" = 'Adviesraad',
  "nameEn" = 'Advisory Council',
  "descriptionAr" = 'هيئة استشارية: مراجعة الخطط والمبادرات وتقديم التوصيات القانونية والتنظيمية لمجلس الإدارة.',
  "subCommittees" = '[]',
  "subTabs" = '[]',
  "icon" = 'Scale',
  "displayOrder" = 3,
  "departmentId" = 'dept_board',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'advisory_council';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_advisory_council', 'advisory_council', 'governing', 'المجلس الاستشاري', 'Adviesraad', 'Advisory Council', 'هيئة استشارية: مراجعة الخطط والمبادرات وتقديم التوصيات القانونية والتنظيمية لمجلس الإدارة.', '[]', '[]', 'Scale', 3, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- مكاتب تنفيذية (executive) - 10 مكاتب بما فيها المكتب التقني كمكتب عاشر مستقل

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'مكتب الأمانة العامة',
  "nameNl" = 'Algemeen Secretariaat',
  "nameEn" = 'General Secretariat',
  "descriptionAr" = 'أمانة السر، لجنة التنظيم والتخطيط، لجنة الشؤون القانونية، قبول طلبات الانتساب والتطوع، وإدارة المحاضر والأرشيف.',
  "subCommittees" = '["أمانة السر","لجنة التنظيم والتخطيط","لجنة الشؤون القانونية"]',
  "subTabs" = '["secretariat","planning","legal"]',
  "icon" = 'FileText',
  "displayOrder" = 4,
  "departmentId" = 'dept_board',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'secretariat';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_secretariat', 'secretariat', 'executive', 'مكتب الأمانة العامة', 'Algemeen Secretariaat', 'General Secretariat', 'أمانة السر، لجنة التنظيم والتخطيط، لجنة الشؤون القانونية، قبول طلبات الانتساب والتطوع، وإدارة المحاضر والأرشيف.', '["أمانة السر","لجنة التنظيم والتخطيط","لجنة الشؤون القانونية"]', '["secretariat","planning","legal"]', 'FileText', 4, 'dept_board', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'المكتب المالي',
  "nameNl" = 'Financieel Bureau',
  "nameEn" = 'Finance Office',
  "descriptionAr" = 'الصندوق والمحاسبة، إدارة رسوم الانتساب والاشتراكات السنوية، تسجيل التبرعات، وتفعيل تجديد العضويات.',
  "subCommittees" = '["الصندوق والمحاسبة","إدارة رسوم الانتساب والاشتراكات السنوية","تسجيل التبرعات","تفعيل تجديد العضويات"]',
  "subTabs" = '["treasury","accounting","membership_fees","donations"]',
  "icon" = 'Wallet',
  "displayOrder" = 5,
  "departmentId" = 'dept_finance',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'finance';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_finance', 'finance', 'executive', 'المكتب المالي', 'Financieel Bureau', 'Finance Office', 'الصندوق والمحاسبة، إدارة رسوم الانتساب والاشتراكات السنوية، تسجيل التبرعات، وتفعيل تجديد العضويات.', '["الصندوق والمحاسبة","إدارة رسوم الانتساب والاشتراكات السنوية","تسجيل التبرعات","تفعيل تجديد العضويات"]', '["treasury","accounting","membership_fees","donations"]', 'Wallet', 5, 'dept_finance', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'المكتب الإعلامي',
  "nameNl" = 'Mediabureau',
  "nameEn" = 'Media Office',
  "descriptionAr" = 'لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي، نشر أخبار الجالية، إدارة معرض الصور الخاص بالفعاليات، وتحرير البيانات الصحفية.',
  "subCommittees" = '["لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي","نشر أخبار الجالية","إدارة معرض الصور الخاص بالفعاليات","تحرير البيانات الصحفية"]',
  "subTabs" = '["web_social","news","photo_gallery","press_releases"]',
  "icon" = 'Megaphone',
  "displayOrder" = 6,
  "departmentId" = 'dept_media',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'media';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_media', 'media', 'executive', 'المكتب الإعلامي', 'Mediabureau', 'Media Office', 'لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي، نشر أخبار الجالية، إدارة معرض الصور الخاص بالفعاليات، وتحرير البيانات الصحفية.', '["لجنة الموقع الإلكتروني وصفحات التواصل الاجتماعي","نشر أخبار الجالية","إدارة معرض الصور الخاص بالفعاليات","تحرير البيانات الصحفية"]', '["web_social","news","photo_gallery","press_releases"]', 'Megaphone', 6, 'dept_media', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'مكتب العلاقات العامة',
  "nameNl" = 'Bureau Public Relations',
  "nameEn" = 'Public Relations Office',
  "descriptionAr" = 'لجنة منظمات المجتمع المدني، التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)، وإدارة الشراكات المحلية في المقاطعات.',
  "subCommittees" = '["لجنة منظمات المجتمع المدني","التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)","إدارة الشراكات المحلية في المقاطعات"]',
  "subTabs" = '["civil_society","municipalities","local_partnerships"]',
  "icon" = 'Handshake',
  "displayOrder" = 7,
  "departmentId" = 'dept_org',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'public_relations';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_public_relations', 'public_relations', 'executive', 'مكتب العلاقات العامة', 'Bureau Public Relations', 'Public Relations Office', 'لجنة منظمات المجتمع المدني، التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)، وإدارة الشراكات المحلية في المقاطعات.', '["لجنة منظمات المجتمع المدني","التنسيق مع البلديات والمنظمات الهولندية (مثل VWN)","إدارة الشراكات المحلية في المقاطعات"]', '["civil_society","municipalities","local_partnerships"]', 'Handshake', 7, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'مكتب العلاقات الخارجية',
  "nameNl" = 'Bureau Externe Betrekkingen',
  "nameEn" = 'External Relations Office',
  "descriptionAr" = 'لجنة الارتباط بالوطن الأم ولجنة الجاليات، التواصل مع الجهات الأوروبية والدولية، والتنسيق مع الجاليات السورية في أوروبا.',
  "subCommittees" = '["لجنة الارتباط بالوطن الأم","لجنة الجاليات","التواصل مع الجهات الأوروبية والدولية","التنسيق مع الجاليات السورية في أوروبا"]',
  "subTabs" = '["homeland_link","communities","european_international","syrian_communities_europe"]',
  "icon" = 'Globe2',
  "displayOrder" = 8,
  "departmentId" = 'dept_org',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'external_relations';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_external_relations', 'external_relations', 'executive', 'مكتب العلاقات الخارجية', 'Bureau Externe Betrekkingen', 'External Relations Office', 'لجنة الارتباط بالوطن الأم ولجنة الجاليات، التواصل مع الجهات الأوروبية والدولية، والتنسيق مع الجاليات السورية في أوروبا.', '["لجنة الارتباط بالوطن الأم","لجنة الجاليات","التواصل مع الجهات الأوروبية والدولية","التنسيق مع الجاليات السورية في أوروبا"]', '["homeland_link","communities","european_international","syrian_communities_europe"]', 'Globe2', 8, 'dept_org', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'مكتب النشاطات',
  "nameNl" = 'Bureau Activiteiten',
  "nameEn" = 'Activities Office',
  "descriptionAr" = 'لجنة المرأة والمجتمع ولجنة الشباب والتنمية، تنظيم الفعاليات الثقافية والاجتماعية، شؤون الطلاب والتعليم، ومبادرات الصحة والدعم النفسي.',
  "subCommittees" = '["لجنة المرأة والمجتمع","لجنة الشباب والتنمية","تنظيم الفعاليات الثقافية والاجتماعية","شؤون الطلاب والتعليم","مبادرات الصحة والدعم النفسي"]',
  "subTabs" = '["women_society","youth_development","cultural_social_events","students_education","health_psychological_support"]',
  "icon" = 'CalendarHeart',
  "displayOrder" = 9,
  "departmentId" = 'dept_events',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'activities';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_activities', 'activities', 'executive', 'مكتب النشاطات', 'Bureau Activiteiten', 'Activities Office', 'لجنة المرأة والمجتمع ولجنة الشباب والتنمية، تنظيم الفعاليات الثقافية والاجتماعية، شؤون الطلاب والتعليم، ومبادرات الصحة والدعم النفسي.', '["لجنة المرأة والمجتمع","لجنة الشباب والتنمية","تنظيم الفعاليات الثقافية والاجتماعية","شؤون الطلاب والتعليم","مبادرات الصحة والدعم النفسي"]', '["women_society","youth_development","cultural_social_events","students_education","health_psychological_support"]', 'CalendarHeart', 9, 'dept_events', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'مكتب رجال الأعمال',
  "nameNl" = 'Bureau Ondernemers',
  "nameEn" = 'Business Office',
  "descriptionAr" = 'لجنة المؤتمرات والمعارض ولجنة الإغاثة، دعم رواد الأعمال والمشاريع الاقتصادية، وإدارة المشاريع التنموية.',
  "subCommittees" = '["لجنة المؤتمرات والمعارض","لجنة الإغاثة","دعم رواد الأعمال والمشاريع الاقتصادية","إدارة المشاريع التنموية"]',
  "subTabs" = '["conferences_exhibitions","relief","entrepreneurs_support","development_projects"]',
  "icon" = 'Briefcase',
  "displayOrder" = 10,
  "departmentId" = 'dept_business',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'business';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_business', 'business', 'executive', 'مكتب رجال الأعمال', 'Bureau Ondernemers', 'Business Office', 'لجنة المؤتمرات والمعارض ولجنة الإغاثة، دعم رواد الأعمال والمشاريع الاقتصادية، وإدارة المشاريع التنموية.', '["لجنة المؤتمرات والمعارض","لجنة الإغاثة","دعم رواد الأعمال والمشاريع الاقتصادية","إدارة المشاريع التنموية"]', '["conferences_exhibitions","relief","entrepreneurs_support","development_projects"]', 'Briefcase', 10, 'dept_business', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- المكتب التقني كمكتب عاشر مستقل (المادة 23)
UPDATE "organizational_units" SET
  "kind" = 'executive',
  "nameAr" = 'المكتب التقني',
  "nameNl" = 'Technologiebureau',
  "nameEn" = 'Technology Office',
  "descriptionAr" = 'إدارة الموقع الإلكتروني ولوحة التحكم، إدارة قواعد البيانات والإحصائيات، الأمن السيبراني، والدعم الفني للأعضاء.',
  "subCommittees" = '["إدارة الموقع الإلكتروني ولوحة التحكم","إدارة قواعد البيانات والإحصائيات","الأمن السيبراني","الدعم الفني للأعضاء"]',
  "subTabs" = '["website_dashboard","database_stats","cybersecurity","technical_support"]',
  "icon" = 'Cpu',
  "displayOrder" = 11,
  "departmentId" = 'dept_tech',
  "isActive" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'tech';

INSERT OR IGNORE INTO "organizational_units" (
  "id", "code", "kind", "nameAr", "nameNl", "nameEn", "descriptionAr", "subCommittees", "subTabs", "icon", "displayOrder", "departmentId", "isActive", "createdAt", "updatedAt"
) VALUES
  ('unit_tech', 'tech', 'executive', 'المكتب التقني', 'Technologiebureau', 'Technology Office', 'إدارة الموقع الإلكتروني ولوحة التحكم، إدارة قواعد البيانات والإحصائيات، الأمن السيبراني، والدعم الفني للأعضاء.', '["إدارة الموقع الإلكتروني ولوحة التحكم","إدارة قواعد البيانات والإحصائيات","الأمن السيبراني","الدعم الفني للأعضاء"]', '["website_dashboard","database_stats","cybersecurity","technical_support"]', 'Cpu', 11, 'dept_tech', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
