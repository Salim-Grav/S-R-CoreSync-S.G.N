-- 0004_member_membership
--
-- لماذا؟
--   لا توجد حقول لعضوية مدفوعة على `Member`، فلا يمكن للإدارة تفعيل باقة
--   ولا للمستخدم رؤية حالتها أو تاريخ انتهائها.
--
-- ملاحظة: `ADD COLUMN` غير مدعوم بـ`IF NOT EXISTS` في SQLite، لكن
--   `scripts/31-migrate.mjs` يتجاهل خطأ «duplicate column name» فتصبح
--   إعادة التنفيذ آمنة (وإن سُجّل الملف مرة واحدة فقط في `_sgn_migrations`).

ALTER TABLE "Member" ADD COLUMN "plan" TEXT;
ALTER TABLE "Member" ADD COLUMN "membershipStartedAt" DATETIME;
ALTER TABLE "Member" ADD COLUMN "membershipExpiresAt" DATETIME;

CREATE INDEX IF NOT EXISTS "Member_plan_membershipExpiresAt_idx" ON "Member"("plan", "membershipExpiresAt");
