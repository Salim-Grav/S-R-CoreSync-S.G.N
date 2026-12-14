-- 0015_task_scheduling.sql
-- جدولة الأعمال وتوزيع المسؤوليات:
--   Task.startDate        : تاريخ بدء التنفيذ المخطط (اختياري)
--   Task.recurrence       : none | daily | weekly | biweekly | monthly
--   Task.recurrenceUntil  : آخر تاريخ يُسمح فيه بتوليد النسخة التالية
--   Task.reminderLevel    : 0=بلا تذكير، 1=تذكير اقتراب التسليم، 2=تذكير التأخر
--   Task.completedAt      : لحظة الإنجاز (تُملأ عند done وتُفرَّغ عند إعادة الفتح)
--   فهارس مساعدة لاستعلامات الاستحقاق والتذكير.
-- تُنفَّذ مرة واحدة عبر جدول _sgn_migrations (scripts/31-migrate.mjs).

ALTER TABLE "Task" ADD COLUMN "startDate" DATETIME;
ALTER TABLE "Task" ADD COLUMN "recurrence" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "Task" ADD COLUMN "recurrenceUntil" DATETIME;
ALTER TABLE "Task" ADD COLUMN "reminderLevel" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "completedAt" DATETIME;

CREATE INDEX IF NOT EXISTS "Task_status_dueDate_idx" ON "Task"("status", "dueDate");
CREATE INDEX IF NOT EXISTS "Task_status_reminderLevel_idx" ON "Task"("status", "reminderLevel");
