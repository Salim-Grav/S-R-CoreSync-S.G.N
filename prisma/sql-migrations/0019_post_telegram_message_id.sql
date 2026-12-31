-- 0019_post_telegram_message_id.sql
-- إضافة عمود telegramMessageId إلى جدول Post لتخزين معرف رسالة تيليغرام بعد النشر الناجح.
-- هذا العمود موجود في prisma/schema.prisma ولكن لم يُطبّق عبر ملف ترحيل سابق.

ALTER TABLE "Post" ADD COLUMN "telegramMessageId" TEXT;
