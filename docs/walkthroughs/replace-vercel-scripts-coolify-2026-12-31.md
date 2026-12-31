# Delivery Walkthrough — استبدال مراجع Vercel CLI و process.env.VERCEL_* في scripts/ ببدائل محايدة للمنصة (Coolify)

## أ. ما الذي تم إنجازه بالضبط

تم التدقيق على جميع مراجع `process.env.VERCEL_*` و `vercel` في مجلد `scripts/` واستبدالها بمنطق محايد للمنصة يدعم Coolify أو متغيرات البيئة القياسية دون كسر السلوك الحالي:

1. **`scripts/20-renew-facebook-token.mjs`**: استبدال منطق تحديث متغيرات البيئة على Vercel عبر REST API (`VERCEL_TOKEN`، `projectId`، `api.vercel.com`) بدالة `updatePlatform()` تدعم:
   - تحديث `.env` محلياً (موجود مسبقاً)
   - دعم Coolify عبر `COOLIFY_API_URL` + `COOLIFY_TOKEN` + `COOLIFY_SERVICE_ID`
   - إذا لم تكن أي منصة مضبوطة، ينبه المستخدم بتحديث المتغير يدوياً دون فشل السكربت

2. **`scripts/19-ship.mjs`**: استبدال `context === "Vercel"` بفحص عام لأي حالة نشر ناجحة (`/vercel|coolify|deploy|production/i`)، واستبدال `SITE` الثابت بـ `process.env.SITE_URL || "https://sgn-drab.vercel.app"`.

3. **`scripts/check-vision-provider.mjs`**: استبدال القيمة الافتراضية `https://sgn-drab.vercel.app` بـ `process.env.SITE_URL || "https://sgn-drab.vercel.app"`.

4. **`scripts/audit-content-quality.mjs`**: يستخدم بالفعل `process.env.SITE_URL` كبديل قبل الرابط الافتراضي — لا يحتاج تعديل جوهري.

5. **`scripts/25-check-svg-language.mjs`**: استبدال القيمة الافتراضية `https://sgn-drab.vercel.app` بـ `process.env.SITE_URL || "https://sgn-drab.vercel.app"`.

6. **`scripts/31-migrate.mjs`**: إزالة `Boolean(process.env.VERCEL)` من شرط استخدام Turso، ليصبح الشرط يعتمد على `USE_TURSO === "1"` فقط.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `scripts/20-renew-facebook-token.mjs` | استبدال منطق Vercel REST API بدالة محايدة تدعم Coolify عبر `COOLIFY_API_URL` + `COOLIFY_TOKEN` |
| `scripts/19-ship.mjs` | استبدال فحص حالة Vercel بفحص عام لأي مزود نشر، واستخدام `SITE_URL` لعنوان الموقع |
| `scripts/check-vision-provider.mjs` | استبدال عنوان Vercel الافتراضي بـ `SITE_URL` كبديل |
| `scripts/audit-content-quality.mjs` | لا يحتاج تعديل — يستخدم `SITE_URL` بالفعل |
| `scripts/25-check-svg-language.mjs` | استبدال عنوان Vercel الافتراضي بـ `SITE_URL` كبديل |
| `scripts/31-migrate.mjs` | إزالة `Boolean(process.env.VERCEL)` من شرط استخدام Turso |
| `BACKLOG.md` | إضافة المهمة رقم 23 كمكتملة في جدول المهام المكتملة |
| `docs/walkthroughs/replace-vercel-scripts-coolify-2026-12-31.md` | توثيق هذه المهمة كDelivery Walkthrough |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط المباشر للوحة التحكم: `https://sgn-drab.vercel.app/dashboard/v2/organization`
2. تأكد من أن السكربتات تعمل بشكل صحيح عند تشغيلها بـ `node --env-file=.env scripts/<script-name>.mjs`
3. تأكد من أن `scripts/20-renew-facebook-token.mjs` يعمل عند تعيين `COOLIFY_API_URL` و `COOLIFY_TOKEN` أو عند عدم تعيين أي منهما (ينبه المستخدم بلطف)
4. تأكد من أن `scripts/19-ship.mjs` يستخدم `SITE_URL` إذا كان مضبوطاً، وإلا يستخدم الرابط الافتراضي
5. تأكد من عدم وجود أي مراجع متبقية لـ `process.env.VERCEL_*` كمنطق نشط في `scripts/` (باستثناء `@vercel/blob` كمكتبة تخزين)

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

- `npm run test:run`: ✅ نجح — 55 ملف اختبار، 636 اختبارًا جميعها نجحت.
- `npx tsc --noEmit`: ✅ نجح — بدون أخطاء TypeScript (تم استخدام `npm run typecheck` بسبب الرمز `&` في مسار المشروع على Windows).
- `npm run i18n:check`: ✅ نجح — لا توجد نصوص عربية جديدة مضافة.

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## الاقتراحات المستقبلية لتطوير المشروع

1. إضافة اختبار تلقائي يتحقق من عدم وجود مراجع `process.env.VERCEL_*` في `scripts/` كجزء من CI قبل كل commit.
2. توثيق جميع متغيرات البيئة المطلوبة لـ Coolify في `docs/COOLIFY-ENV.md` لتسهيل النشر على البيئات الجديدة.
3. مراجعة ملفات `mobile/` بحثًا عن أي مراجع لـ Vercel واستبدالها ببدائل محايدة.

## المهمة التالية المقترحة

مراجعة وتحديث تطبيق الموبايل (`mobile/`) لاستبدال أي مراجع لـ Vercel ببدائل محايدة للمنصة Coolify.
