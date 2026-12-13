-- 0010_membership_link_and_leadership_category.sql
-- 1. ربط الأعضاء المنتسبين بجدول المستخدمين (كود المقاطعة + رقم العضوية التسلسلي)
-- 2. تصنيف هيكل مجلس الإدارة إلى مجلس حالي (current_board) وشخصيات مميزة / أعضاء مساهمين (honored_contributors)

ALTER TABLE "User" ADD COLUMN "provinceCode" TEXT;
ALTER TABLE "User" ADD COLUMN "membershipNumber" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "User_membershipNumber_key" ON "User"("membershipNumber");
CREATE INDEX IF NOT EXISTS "User_provinceCode_status_idx" ON "User"("provinceCode", "status");

ALTER TABLE "board_members" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'current_board';
ALTER TABLE "board_members" ADD COLUMN "displayOrder" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "board_members_category_displayOrder_idx" ON "board_members"("category", "displayOrder");

-- تعبئة أرقام العضوية وكود المقاطعة للأعضاء المعتمدين المرتبطين مسبقاً
UPDATE "User"
SET "membershipNumber" = (
  SELECT 'SGN-' || printf('%04d', m."memberNumber")
  FROM "Member" m
  WHERE m."userId" = "User"."id" AND m."memberNumber" IS NOT NULL AND m."status" IN ('accepted', 'active')
)
WHERE "membershipNumber" IS NULL
  AND EXISTS (
    SELECT 1 FROM "Member" m
    WHERE m."userId" = "User"."id" AND m."memberNumber" IS NOT NULL AND m."status" IN ('accepted', 'active')
  );

-- نقل الشخصيات المميزة والأعضاء المساهمين المستقيلين من قائمة المجلس الحالي إلى بند التكريم المستقل
UPDATE "board_members"
SET "category" = 'honored_contributors',
    "displayOrder" = 1,
    "titleAr" = 'عضو مؤسس ومساهم متميز',
    "titleEn" = 'Founding Member & Distinguished Contributor',
    "bioPoints" = '["من الشخصيات الفاعلة والمساهمة في تأسيس ودعم مسيرة الجالية السورية في هولندا."]'
WHERE "id" = '64e5bade-31ad-44cf-bdfa-e3d5472dc93e' OR "nameEn" = 'Ahmad Alharfi';

UPDATE "board_members"
SET "category" = 'honored_contributors',
    "displayOrder" = 2,
    "titleAr" = 'عضو مساهم وشخصية مجتمعية مميزة',
    "titleEn" = 'Contributing Member & Distinguished Community Figure',
    "bioPoints" = '["مساهمات بارزة في العمل الاجتماعي والثقافي وخدمة أبناء الجالية."]'
WHERE "id" = '55682754-f97e-427d-96f4-620502773b44' OR "nameEn" = 'Huda Alhallak';

UPDATE "board_members"
SET "category" = 'honored_contributors',
    "displayOrder" = 3,
    "titleAr" = 'عضو مساهم وشخصية مجتمعية مميزة',
    "titleEn" = 'Contributing Member & Distinguished Community Figure',
    "bioPoints" = '["دور فاعل ومقدر في دعم المبادرات المجتمعية والتنظيمية للجالية."]'
WHERE "id" = '6bc0f866-9e41-413f-8627-87c039a3b786' OR "nameEn" = 'Hasan Alhasan (Qutaini)';
