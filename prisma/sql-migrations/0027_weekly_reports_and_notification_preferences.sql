-- 0027_weekly_reports_and_notification_preferences.sql
-- إضافة جداول التقارير الأسبوعية وتفضيلات الإشعارات للمستخدمين
-- يدعم نظام الإشعارات الفورية والتقارير التلقائية لمديري المكاتب

-- جدول التقارير الأسبوعية التلقائية
CREATE TABLE IF NOT EXISTS "weekly_reports" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "unit_id" TEXT,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "metrics_json" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'generated',
  "generated_by_id" TEXT,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "weekly_reports_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "organizational_units" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "weekly_reports_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "weekly_reports_unit_id_created_at_idx" ON "weekly_reports"("unit_id", "created_at");
CREATE INDEX IF NOT EXISTS "weekly_reports_created_at_idx" ON "weekly_reports"("created_at");

-- جدول تفضيلات الإشعارات للمستخدمين
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "user_id" TEXT NOT NULL UNIQUE,
  "push_enabled" INTEGER NOT NULL DEFAULT 1,
  "email_enabled" INTEGER NOT NULL DEFAULT 0,
  "task_alerts" INTEGER NOT NULL DEFAULT 1,
  "proposal_alerts" INTEGER NOT NULL DEFAULT 1,
  "report_alerts" INTEGER NOT NULL DEFAULT 1,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "notification_preferences_user_id_idx" ON "notification_preferences"("user_id");

-- التسجيل يُدار تلقائياً بواسطة scripts/31-migrate.mjs (جدول _sgn_migrations)
