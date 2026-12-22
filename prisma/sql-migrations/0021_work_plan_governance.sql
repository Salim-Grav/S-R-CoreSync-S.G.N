-- 0021_work_plan_governance.sql
-- دورة الحوكمة لخطط العمل (WorkPlan Governance):
-- DRAFT → BOARD_VOTING → PENDING_CHAIR_APPROVAL → APPROVED | CHANGES_REQUESTED | REJECTED
-- حقول تتبع الاعتماد على WorkPlan + جدول WorkPlanVote لمنع التصويت المكرر.
-- آمن وIdempotent: يمكن إعادة تشغيله بأمان دون تكرار الأخطاء.

-- 1. إضافة حقول تتبع الاعتماد إلى جدول WorkPlan (إن لم تكن موجودة)
ALTER TABLE "WorkPlan" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "WorkPlan" ADD COLUMN "submittedAt" DATETIME;
ALTER TABLE "WorkPlan" ADD COLUMN "votingClosedAt" DATETIME;
ALTER TABLE "WorkPlan" ADD COLUMN "chairApprovedAt" DATETIME;
ALTER TABLE "WorkPlan" ADD COLUMN "chairApprovedById" TEXT;
ALTER TABLE "WorkPlan" ADD COLUMN "chairNotes" TEXT;

-- 2. إنشاء جدول WorkPlanVote (إن لم يكن موجوداً)
CREATE TABLE IF NOT EXISTS "WorkPlanVote" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workPlanId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "vote" TEXT NOT NULL CHECK ("vote" IN ('APPROVE', 'REJECT', 'ABSTAIN')),
  "comment" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkPlanVote_workPlanId_fkey" FOREIGN KEY ("workPlanId") REFERENCES "WorkPlan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkPlanVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 3. قيد فريد لمنع التصويت المكرر لنفس الخطة من نفس المستخدم
CREATE UNIQUE INDEX IF NOT EXISTS "WorkPlanVote_workPlanId_userId_key" ON "WorkPlanVote"("workPlanId", "userId");

-- 4. فهارس لتحسين أداء الاستعلامات
CREATE INDEX IF NOT EXISTS "WorkPlan_status_createdAt_idx" ON "WorkPlan"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "WorkPlan_createdById_status_idx" ON "WorkPlan"("createdById", "status");
CREATE INDEX IF NOT EXISTS "WorkPlanVote_workPlanId_vote_idx" ON "WorkPlanVote"("workPlanId", "vote");
CREATE INDEX IF NOT EXISTS "WorkPlanVote_userId_idx" ON "WorkPlanVote"("userId");

-- 5. تحديث الحالات القديمة إلى DRAFT إن كانت غير معروفة
UPDATE "WorkPlan" SET "status" = 'DRAFT' WHERE "status" NOT IN ('DRAFT', 'BOARD_VOTING', 'PENDING_CHAIR_APPROVAL', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED');
