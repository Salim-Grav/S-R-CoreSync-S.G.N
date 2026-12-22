-- إزالة القيود الفريدة التي تمنع تعيينات متعددة لنفس المستخدم في نفس الوحدة
-- هذا يسمح للمستخدم بأن يكون له مناصب متعددة في مكاتب مختلفة أو مناصب متعددة في نفس المكتب
DROP INDEX IF EXISTS "unit_assignments.unitId_targetType_targetId_key";

-- إضافة فهرس مركب جديد للبحث السريع بدون قيود فريدة
CREATE INDEX IF NOT EXISTS "unit_assignments.unitId_targetType_targetId_idx" ON "unit_assignments"("unitId", "targetType", "targetId");

-- تسجيل الترحيل
INSERT OR IGNORE INTO "_sgn_migrations"("id", "name", "appliedAt") VALUES ('0024', 'unit_assignment_multi_role', datetime('now'));
