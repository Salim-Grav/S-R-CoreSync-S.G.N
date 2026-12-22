-- إزالة القيود الفريدة التي تمنع تعيينات متعددة لنفس المستخدم في نفس الوحدة
-- هذا يسمح للمستخدم بأن يكون له مناصب متعددة في مكاتب مختلفة أو مناصب متعددة في نفس المكتب
DROP INDEX IF EXISTS "unit_assignments.unitId_targetType_targetId_key";

-- إضافة فهرس مركب جديد للبحث السريع بدون قيود فريدة
CREATE INDEX IF NOT EXISTS "unit_assignments.unitId_targetType_targetId_idx" ON "unit_assignments"("unitId", "targetType", "targetId");

-- التسجيل يُدار تلقائياً بواسطة scripts/31-migrate.mjs (جدول _sgn_migrations)
