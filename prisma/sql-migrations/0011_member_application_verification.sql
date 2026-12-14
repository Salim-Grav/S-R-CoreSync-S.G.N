-- 0011_member_application_verification.sql
-- إثبات ملكية وسيلة التواصل عند تقديم طلب الانتساب (تحقق OTP من طرف الخادم):
-- 1) أعمدة إصدار توكن إثبات الملكية على OtpCode (يُخزَّن هاش التوكن فقط)
-- 2) أعمدة تسجيل الوسيلة المُوثَّقة على Member لمنع ربط الحساب بالبريد غير المُثبت

ALTER TABLE "OtpCode" ADD COLUMN "verifiedAt" DATETIME;
ALTER TABLE "OtpCode" ADD COLUMN "tokenHash" TEXT;
ALTER TABLE "OtpCode" ADD COLUMN "tokenExpiresAt" DATETIME;
ALTER TABLE "OtpCode" ADD COLUMN "consumedAt" DATETIME;

CREATE UNIQUE INDEX IF NOT EXISTS "OtpCode_tokenHash_key" ON "OtpCode"("tokenHash");

ALTER TABLE "Member" ADD COLUMN "verifiedIdentifier" TEXT;
ALTER TABLE "Member" ADD COLUMN "verifiedChannel" TEXT;
