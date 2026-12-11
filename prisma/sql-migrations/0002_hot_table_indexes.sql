-- 0002_hot_table_indexes
--
-- فهارس الجداول الساخنة + قيدان فريدان (بدون أي فقدان بيانات).
-- كل الأوامر idempotent: إعادة التشغيل على قاعدة مُطبَّقة لا تفعل شيئاً.
--
-- ملاحظة: تأكد قبل تشغيله على قاعدة فيها بيانات من عدم وجود تكرارات في
-- `Member.email` و`board_members.userId` (تم التحقق: ٠ تكرار على Turso والمحلي).

CREATE INDEX IF NOT EXISTS "Event_published_date_idx" ON "Event"("published", "date");
CREATE INDEX IF NOT EXISTS "Member_status_idx" ON "Member"("status");
CREATE INDEX IF NOT EXISTS "Member_nlProvincie_nlCity_idx" ON "Member"("nlProvincie", "nlCity");
CREATE INDEX IF NOT EXISTS "Notification_userId_read_idx" ON "Notification"("userId", "read");
CREATE INDEX IF NOT EXISTS "Comment_postId_approved_idx" ON "Comment"("postId", "approved");
CREATE INDEX IF NOT EXISTS "Volunteer_status_idx" ON "Volunteer"("status");
CREATE INDEX IF NOT EXISTS "Donation_status_idx" ON "Donation"("status");
CREATE INDEX IF NOT EXISTS "Donation_createdAt_idx" ON "Donation"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "Member_email_key" ON "Member"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "board_members_userId_key" ON "board_members"("userId");
