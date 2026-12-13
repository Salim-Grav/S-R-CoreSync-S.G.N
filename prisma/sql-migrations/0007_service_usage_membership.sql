-- 0007_service_usage_membership
--
-- إضافة تتبّع العضوية المجانية والمدفوعة + عدّاد الاستخدام المجاني (3 محاولات) على جدول المستخدمين
-- وإنشاء جدول سجل استخدام الخدمات (service_usage_logs / ServiceUsageLog) مع مزامنة مبدئية مع جدول Member.

ALTER TABLE "User" ADD COLUMN "membershipType" TEXT NOT NULL DEFAULT 'free_trial';
ALTER TABLE "User" ADD COLUMN "freeUsesCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "membershipExpiresAt" DATETIME;

CREATE INDEX IF NOT EXISTS "User_membershipType_membershipExpiresAt_idx"
  ON "User"("membershipType", "membershipExpiresAt");

CREATE TABLE IF NOT EXISTS "ServiceUsageLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "serviceSlug" TEXT NOT NULL,
  "usedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ServiceUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ServiceUsageLog_userId_usedAt_idx"
  ON "ServiceUsageLog"("userId", "usedAt");

CREATE INDEX IF NOT EXISTS "ServiceUsageLog_serviceSlug_usedAt_idx"
  ON "ServiceUsageLog"("serviceSlug", "usedAt");

-- مزامنة الحالات الموجودة من جدول الأعضاء المدفوعين (Member) إلى جدول المستخدمين (User)
UPDATE "User"
SET
  "membershipType" = CASE
    WHEN EXISTS (
      SELECT 1 FROM "Member" m
      WHERE m."userId" = "User"."id"
        AND m."plan" IS NOT NULL AND m."plan" != '' AND m."plan" != 'none'
        AND (m."membershipExpiresAt" IS NULL OR datetime(m."membershipExpiresAt") > datetime('now'))
    ) THEN 'active_member'
    WHEN EXISTS (
      SELECT 1 FROM "Member" m
      WHERE m."userId" = "User"."id"
        AND m."plan" IS NOT NULL AND m."plan" != '' AND m."plan" != 'none'
        AND m."membershipExpiresAt" IS NOT NULL AND datetime(m."membershipExpiresAt") <= datetime('now')
    ) THEN 'expired'
    ELSE "membershipType"
  END,
  "membershipExpiresAt" = COALESCE(
    (SELECT m."membershipExpiresAt" FROM "Member" m WHERE m."userId" = "User"."id" LIMIT 1),
    "membershipExpiresAt"
  );
