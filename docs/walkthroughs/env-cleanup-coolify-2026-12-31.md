# Delivery Walkthrough — تنظيف متغيرات البيئة لمنصة Coolify

## أ. ما الذي تم إنجازه بالضبط

1. **تحديث `.env.example`**:
   - إضافة جميع متغيرات الإنتاج الإلزامية لـ Coolify مع وصف واضح لكل منها:
     - `NEXTAUTH_SECRET` — سر توقيع جلسات NextAuth
     - `ENCRYPTION_SECRET` — مفتاح تشفير الخزنة والمستندات الحساسة
     - `TURSO_DATABASE_URL` — رابط قاعدة إنتاج Turso/libSQL
     - `TURSO_AUTH_TOKEN` — توكن مصادقة Turso
     - `REDIS_URL` — رابط Redis (Upstash أو محلي)
     - `REDIS_TOKEN` — توكن Redis REST
     - `CRON_SECRET` — حماية مسارات الكران الدورية
     - `SGN_ADMIN_SECRET` — سر مسارات الإدارة المحمية
     - `MOBILE_TOKEN_SECRET` — توقيع توكن تطبيق الموبايل
     - `NEXT_PUBLIC_APP_URL` — عنوان التطبيق العام
     - `NEXTAUTH_URL` — عنوان NextAuth
   - توثيق `NEXT_PUBLIC_SITE_URL` كبديل لعنوان الموقع العام (`https://www.sy-nl.com`)
   - نقل متغيرات Vercel الخاصة (`VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_TOKEN`, `BLOB_READ_WRITE_TOKEN`) إلى قسم "سابق/خاص بـ Vercel — غير مطلوب على Coolify" مع تعليق توضيحي
   - إزالة المتغيرات المعطلة (commented) مثل `S3_*` من `.env.example`

2. **معالجة متسقة لـ `NEXT_PUBLIC_SITE_URL`**:
   - مراجعة `src/lib/site.ts` — الدالة `resolveSiteUrl()` تقرأ `NEXT_PUBLIC_APP_URL` ثم `NEXT_PUBLIC_SITE_URL` كبديل، مع رفض أي قيمة محلية (localhost) والعودة إلى `FALLBACK = "https://www.sy-nl.com"` للإنتاج
   - لم يتم لمس `prisma/schema.prisma` أو ملف `.env` المحلي

3. **التحقق من جودة الكود**:
   - `npm run test:run` — 55 ملف اختبار، 636 اختبار نجح (0 فشل)
   - `npx tsc --noEmit` — 0 أخطاء TypeScript
   - `npm run i18n:check` — نجح، لا توجد نصوص عربية جديدة مضافة

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|-------|
| `.env.example` | تحديث متغيرات الإنتاج الإلزامية لـ Coolify، توثيق `NEXT_PUBLIC_SITE_URL`، نقل متغيرات Vercel الخاصة إلى قسم "سابق/خاص بـ Vercel" |
| `src/lib/site.ts` | توثيق الدالة `resolveSiteUrl()` لتوضيح معالجة متسقة لـ `NEXT_PUBLIC_APP_URL` و `NEXT_PUBLIC_SITE_URL` |
| `BACKLOG.md` | إضافة المهمة رقم 21 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/env-cleanup-coolify-2026-12-31.md` | ملف walkthrough هذا |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح لوحة التحكم V2 على الرابط: `https://www.sy-nl.com/dashboard/v2`
2. تأكد من أن جميع الروابط الداخلية والمقالات تستخدم النطاق `https://www.sy-nl.com` وليس `localhost` أو `sgn-drab.vercel.app`
3. تحقق من صفحة `/api/health` للتأكد من أن Redis وCRON_SECRET مضبوطة بشكل صحيح
4. تأكد من أن جلسات NextAuth تعمل بشكل صحيح بعد إعادة التشغيل (بفضل `NEXTAUTH_SECRET`)

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح بدون أخطاء** — 0 أخطاء TypeScript.

---

## مؤشر إتمام المهمة

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

---

## اقتراحات مستقبلية لتطوير المشروع

1. استبدال `BLOB_READ_WRITE_TOKEN` في `src/lib/sync/db-sync.ts` بحلول تخزين محايدة للمنصة (مثل S3 متوافق أو تخزين محلي على Coolify) بدلاً من الاعتماد على Vercel Blob.
2. إضافة فحص تلقائي في `scripts/verify-production-env.mjs` للتحقق من وجود جميع متغيرات Coolify الإلزامية قبل النشر.
3. توثيق متغيرات البيئة في `docs/` بجدول يوضح أي متغيرات إلزامية وأيها اختيارية لكل بيئة (تطوير، إنتاج).

## المهمة التالية المقترحة

مراجعة واستبدال استدعاءات `process.env.VERCEL_*` في الكود المصدري (`src/lib/ai/chat.ts`، `src/lib/sync/db-sync.ts`، السكربتات) ببدائل محايدة للمنصة تعمل على Coolify دون الاعتماد على متغيرات Vercel.
