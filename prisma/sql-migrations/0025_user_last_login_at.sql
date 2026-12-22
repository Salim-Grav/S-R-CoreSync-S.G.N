-- إضافة حقل lastLoginAt إلى جدول User (إن لم يكن موجوداً)
-- يدعم التتبع الزمني لآخر دخول لكل مستخدم في لوحة التحكم
ALTER TABLE "User" ADD COLUMN "lastLoginAt" DATETIME;

-- التسجيل يُدار تلقائياً بواسطة scripts/31-migrate.mjs (جدول _sgn_migrations)
