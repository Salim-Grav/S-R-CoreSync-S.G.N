-- 0006_org_rbac_workflow
--
-- ترقية الهيكل التنظيمي والصلاحيات إلى نموذج المكاتب الـ6 والمستويات (0..3)
-- والصلاحيات الستّ المباشرة، مع خطط العمل والمهام الفرعية ومسار اعتماد المحتوى وسجل الرقابة.

-- 1. جدول المكاتب والأقسام
CREATE TABLE IF NOT EXISTS "Department" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "nameAr" TEXT NOT NULL,
  "nameNl" TEXT NOT NULL,
  "nameEn" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO "Department" ("id", "nameAr", "nameNl", "nameEn", "slug") VALUES
  ('dept_tech', 'الإدارة التقنية والنظام', 'Technisch Beheer', 'Technical Admin', 'tech'),
  ('dept_board', 'الرئاسة والأمانة العامة', 'Bestuur & Secretariaat', 'Board & Secretariat', 'board'),
  ('dept_media', 'المكتب الإعلامي', 'Media Bureau', 'Media Office', 'media'),
  ('dept_org', 'مكتب نائب الرئيس والشؤون التنظيمية', 'Organisatorische Zaken', 'Organizational Affairs', 'org'),
  ('dept_events', 'مكتب الأنشطة والفعاليات', 'Activiteiten & Evenementen', 'Activities & Events', 'events'),
  ('dept_finance', 'المكتب المالي والقانوني', 'Financiën & Juridisch', 'Finance & Legal', 'finance');

-- 2. توسيع جدول المستخدمين بالمستوى والقسم والحالة
ALTER TABLE "User" ADD COLUMN "departmentId" TEXT;
ALTER TABLE "User" ADD COLUMN "roleLevel" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "User" ADD COLUMN "subRoleTitle" TEXT NOT NULL DEFAULT 'عضو منتسب';
ALTER TABLE "User" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "User" ADD COLUMN "isSystemOwner" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "User_departmentId_idx" ON "User"("departmentId");
CREATE INDEX IF NOT EXISTS "User_roleLevel_status_idx" ON "User"("roleLevel", "status");

-- ترحيل الأدوار القديمة حفاظاً على دخول الإدارة الحالية بدون انقطاع
UPDATE "User" SET "roleLevel" = 1, "subRoleTitle" = 'القيادة والإدارة', "isSystemOwner" = 1, "status" = 'active', "departmentId" = COALESCE("departmentId", 'dept_board') WHERE "role" = 'admin';
UPDATE "User" SET "roleLevel" = 2, "subRoleTitle" = 'مدير مكتب', "status" = 'active' WHERE "role" IN ('editor', 'moderator');
UPDATE "User" SET "roleLevel" = 3, "status" = 'active' WHERE "roleLevel" = 3;

-- 3. استبدال جدول الصلاحيات ببنية الحقول الستة المباشرة
DROP TABLE IF EXISTS "UserPermission";
CREATE TABLE "UserPermission" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "canManageDepartmentMembers" INTEGER NOT NULL DEFAULT 0,
  "canCreateWorkPlans" INTEGER NOT NULL DEFAULT 0,
  "canAssignTasks" INTEGER NOT NULL DEFAULT 0,
  "canWriteContent" INTEGER NOT NULL DEFAULT 0,
  "canApprovePublish" INTEGER NOT NULL DEFAULT 0,
  "canViewReports" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- منح المدراء الحاليين كافة الصلاحيات الست تلقائياً
INSERT OR IGNORE INTO "UserPermission" (
  "userId", "canManageDepartmentMembers", "canCreateWorkPlans", "canAssignTasks",
  "canWriteContent", "canApprovePublish", "canViewReports"
)
SELECT "id", 1, 1, 1, 1, 1, 1 FROM "User" WHERE "roleLevel" <= 1;

-- 4. جدول خطط العمل
CREATE TABLE IF NOT EXISTS "WorkPlan" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "departmentId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "startDate" DATETIME,
  "endDate" DATETIME,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkPlan_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "WorkPlan_departmentId_status_idx" ON "WorkPlan"("departmentId", "status");

-- 5. ربط المهام بخطط العمل وتحديث الحالات القياسية (todo | in_progress | review | done)
ALTER TABLE "Task" ADD COLUMN "planId" TEXT;
CREATE INDEX IF NOT EXISTS "Task_planId_status_idx" ON "Task"("planId", "status");
CREATE INDEX IF NOT EXISTS "Task_assignedTo_status_idx" ON "Task"("assignedTo", "status");

UPDATE "Task" SET "status" = 'todo' WHERE "status" = 'pending';
UPDATE "Task" SET "status" = 'done' WHERE "status" IN ('completed', 'closed');

-- 6. توسيع المقالات بمسار الاعتماد والمكتب والترجمات
ALTER TABLE "Post" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'published';
ALTER TABLE "Post" ADD COLUMN "publishedAt" DATETIME;
ALTER TABLE "Post" ADD COLUMN "departmentId" TEXT;
ALTER TABLE "Post" ADD COLUMN "approvedById" TEXT;
ALTER TABLE "Post" ADD COLUMN "bodyNl" TEXT;
ALTER TABLE "Post" ADD COLUMN "bodyEn" TEXT;

CREATE INDEX IF NOT EXISTS "Post_departmentId_status_idx" ON "Post"("departmentId", "status");
UPDATE "Post" SET "status" = CASE WHEN "published" = 1 THEN 'published' ELSE 'draft' END, "publishedAt" = CASE WHEN "published" = 1 THEN COALESCE("publishedAt", "createdAt") ELSE NULL END;

-- 7. سجل الرقابة والعمليات
CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT,
  "action" TEXT NOT NULL,
  "targetTable" TEXT,
  "targetId" TEXT,
  "details" TEXT,
  "ipAddress" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_targetTable_targetId_idx" ON "AuditLog"("targetTable", "targetId");
