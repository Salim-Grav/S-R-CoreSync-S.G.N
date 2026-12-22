-- 0023_complete_lifecycle.sql
-- الحلقات الخمس لدورة العمل المؤسسية (SGN Institutional Workflow Cycle):
-- Loop 1: Auto-spawn tasks + progress% on work plan approval
-- Loop 2: Notification loop for governance events (Notification table already exists)
-- Loop 3: Volunteer contract generation on approval (VolunteerContract table)
-- Loop 4: SLA & escalation (computed dynamically, no new tables needed)
-- Loop 5: Office performance reports (computed dynamically, no new tables needed)
-- آمن وIdempotent: يمكن إعادة تشغيله بأمان دون تكرار الأخطاء.

-- 1. إنشاء جدول VolunteerContract (إن لم يكن موجوداً) — Loop 3
CREATE TABLE IF NOT EXISTS "VolunteerContract" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "volunteerRequestId" TEXT NOT NULL,
  "volunteerId" TEXT NOT NULL,
  "contractType" TEXT NOT NULL DEFAULT 'Vrijwilligersovereenkomst',
  "status" TEXT NOT NULL DEFAULT 'draft', -- draft | generated | signed | downloaded
  "draftUrl" TEXT,
  "qrCodeUrl" TEXT,
  "signedUrl" TEXT,
  "generatedAt" DATETIME,
  "signedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VolunteerContract_volunteerRequestId_fkey" FOREIGN KEY ("volunteerRequestId") REFERENCES "VolunteerRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VolunteerContract_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 2. فهرس فريد لمنع تكرار العقد لنفس الطلب
CREATE UNIQUE INDEX IF NOT EXISTS "VolunteerContract_volunteerRequestId_unique" ON "VolunteerContract"("volunteerRequestId");

-- 3. فهارس لتحسين أداء الاستعلامات
CREATE INDEX IF NOT EXISTS "VolunteerContract_volunteerId_idx" ON "VolunteerContract"("volunteerId");
CREATE INDEX IF NOT EXISTS "VolunteerContract_status_idx" ON "VolunteerContract"("status");
CREATE INDEX IF NOT EXISTS "VolunteerContract_createdAt_idx" ON "VolunteerContract"("createdAt");
