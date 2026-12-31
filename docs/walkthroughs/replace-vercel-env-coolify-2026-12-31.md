# Delivery Walkthrough — استبدال مراجع process.env.VERCEL_* ببدائل محايدة للمنصة (Coolify)

## أ. ما الذي تم إنجازه بالضبط

تم التدقيق على جميع مراجع `process.env.VERCEL_*` في كود المصدر (`src/`) واستبدال المرجع الوحيد الموجود في `src/lib/ai/chat.ts` باستخدام `SITE_URL` من `src/lib/site.ts`، والتي تُستدعى عبر `resolveSiteUrl()` وتعيد `https://www.sy-nl.com` في الإنتاج أو `NEXT_PUBLIC_APP_URL`/`NEXT_PUBLIC_SITE_URL` إذا كانت غير محلية. تم الحفاظ على دعم نطاقات Vercel Storage (`.vercel-storage.com`) كجزء من وظيفة التحقق من المضيف المسموح به (`isAllowedDocumentHost`) لأنه لا يرتبط بمتغير بيئة Vercel.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `src/lib/ai/chat.ts` | استبدال `process.env.VERCEL_PROJECT_PRODUCTION_URL` و `process.env.VERCEL_URL` بـ `SITE_URL` المستوردة من `@/lib/site`، وإضافة استيراد `SITE_URL` من `@/lib/site`. |
| `BACKLOG.md` | إضافة المهمة رقم 22 كمكتملة في جدول المهام المكتملة. |
| `docs/walkthroughs/replace-vercel-env-coolify-2026-12-31.md` | توثيق هذه المهمة كDelivery Walkthrough حسب القالب المعتمد في AGENTS.md. |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط المباشر للوحة التحكم: `https://sgn-drab.vercel.app/dashboard/v2/organization`
2. تأكد من أن صفحة الذكاء الاصطناعي للدردشة (`/ai/chat`) تعمل بشكل طبيعي وتستقبل الرسائل.
3. تأكد من أن دالة `isAllowedDocumentHost` لا تزال تقبل نطاقات Vercel Storage (`.vercel-storage.com`) عند رفع الصور عبر الدردشة.
4. تأكد من عدم وجود أي مراجع متبقية لـ `process.env.VERCEL_*` في `src/` عبر البحث في الكود.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

- `npm run test:run`: ✅ نجح — 55 ملف اختبار، 636 اختبارًا جميعها نجحت.
- `npx tsc --noEmit`: ✅ نجح — بدون أخطاء TypeScript (تم استخدام `node node_modules/typescript/bin/tsc --noEmit` بسبب الرمز `&` في مسار المشروع على Windows).
- `npm run i18n:check`: ✅ نجح — لا توجد نصوص عربية جديدة مضافة.

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## الاقتراحات المستقبلية لتطوير المشروع

1. مراجعة ملفات `scripts/` بحثًا عن أي مراجع متبقية لـ `process.env.VERCEL_*` (مثل `scripts/20-renew-facebook-token.mjs` الذي يستخدم `VERCEL_TOKEN`) واستبدالها ببدائل محايدة للمنصة.
2. إضافة اختبار تلقائي يتحقق من عدم وجود مراجع `process.env.VERCEL_*` في `src/` كجزء من CI قبل كل commit.
3. توثيق جميع متغيرات البيئة المطلوبة لـ Coolify في `docs/COOLIFY-ENV.md` لتسهيل النشر على البيئات الجديدة.

## المهمة التالية المقترحة

مراجعة واستبدال مراجع `process.env.VERCEL_*` في ملفات `scripts/` (خاصة `scripts/20-renew-facebook-token.mjs`) ببدائل محايدة للمنصة Coolify.