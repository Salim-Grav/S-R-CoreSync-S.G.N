-- 0022_volunteer_approval_workflow.sql
-- دورة اعتماد المتطوعين الثنائية (Two-Step Volunteer Approval):
-- مكتب الطلب (Office Head) يُقدّم طلب → المكتب التقني يراجع (PENDING_TECH → PENDING_BOARD | REJECTED)
-- → مجلس الإدارة يعتمد (PENDING_BOARD → APPROVED | REJECTED) وعند الاعتماد يُفعّل المتطوع ويربط بالمكتب.
-- آمن وIdempotent: يمكن إعادة تشغيله بأمان دون تكرار الأخطاء.

-- 1. إنشاء جدول VolunteerRequest (إن لم يكن موجوداً)
CREATE TABLE IF NOT EXISTS "VolunteerRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "unitId" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "proposedRole" TEXT NOT NULL,
  "notes" TEXT,
  -- PENDING_TECH | PENDING_BOARD | APPROVED | REJECTED
  "status" TEXT NOT NULL DEFAULT 'PENDING_TECH',
  "techReviewedById" TEXT,
  "techReviewedAt" DATETIME,
  "techNotes" TEXT,
  "boardReviewedById" TEXT,
  "boardReviewedAt" DATETIME,
  "boardNotes" TEXT,
  -- معرّف المستخدم الذي تم إنشاؤه/تفعيله عند الاعتماد التلقائي (اختياري)
  "createdUserId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VolunteerRequest_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "organizational_units" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VolunteerRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VolunteerRequest_techReviewedById_fkey" FOREIGN KEY ("techReviewedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "VolunteerRequest_boardReviewedById_fkey" FOREIGN KEY ("boardReviewedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "VolunteerRequest_createdUserId_fkey" FOREIGN KEY ("createdUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 2. فهارس لتحسين أداء الاستعلامات
CREATE INDEX IF NOT EXISTS "VolunteerRequest_unitId_status_idx" ON "VolunteerRequest"("unitId", "status");
CREATE INDEX IF NOT EXISTS "VolunteerRequest_status_createdAt_idx" ON "VolunteerRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "VolunteerRequest_requestedById_idx" ON "VolunteerRequest"("requestedById");
CREATE INDEX IF NOT EXISTS "VolunteerRequest_createdUserId_idx" ON "VolunteerRequest"("createdUserId");
