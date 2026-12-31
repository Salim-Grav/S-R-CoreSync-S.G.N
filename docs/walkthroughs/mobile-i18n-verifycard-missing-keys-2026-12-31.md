# Delivery Walkthrough — إضافة مفاتيح i18n الناقصة لقسم verifyCard في mobile/i18n/

## أ. ما الذي تم إنجازه بالضبط

1. **مقارنة مفاتيح i18n**: تم مقارنة أقسام `membership` و `paidMembership` و `verifyCard` و `membershipCard` بين ملفات `mobile/i18n/{ar,en,nl}.json` وملفات `messages/{ar,en,nl}.json` عبر ثلاث لغات (العربية، الإنجليزية، الهولندية).

2. **نتائج المقارنة**:
   - **`membership`**: جميع المفاتيح موجودة ومتطابقة في كلا الجانبين (الموبايل والويب) — لا حاجة لإضافة.
   - **`paidMembership`**: جميع المفاتيح موجودة ومتطابقة في كلا الجانبين — لا حاجة لإضافة.
   - **`membershipCard`**: جميع المفاتيح موجودة ومتطابقة في كلا الجانبين — لا حاجة لإضافة.
   - **`verifyCard`**: تم العثور على 17 مفتاح ناقص في `mobile/i18n/` مقارنة بـ `messages/`:
     - `backHome`, `partnerBadge`, `subtitle`, `checkingBtn`, `scanQrBtn`, `stopCameraBtn`, `cameraHint`, `cameraUnsupported`, `membershipTypeLabel`, `issueDateLabel`, `statusLabel`, `discountEligible`, `notEligible`, `notFoundMessage`, `partnerOnlyTitle`, `partnerOnlyDesc`, `partnerCodeLabel`.

3. **إضافة المفاتيح الناقصة**: تم إضافة 17 مفتاح إلى قسم `verifyCard` في الملفات الثلاثة:
   - `mobile/i18n/ar.json` (العربية — RTL-first)
   - `mobile/i18n/en.json` (الإنجليزية)
   - `mobile/i18n/nl.json` (الهولندية)

4. **الحفاظ على المفاتيح الموجودة**: أقسام `membership` و `paidMembership` و `membershipCard` لم تُعدل لأنها مكتملة ومتطابقة بالفعل.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `mobile/i18n/ar.json` | إضافة 17 مفتاح ناقص إلى قسم `verifyCard` باللغة العربية (RTL-first) |
| `mobile/i18n/en.json` | إضافة 17 مفتاح ناقص إلى قسم `verifyCard` باللغة الإنجليزية |
| `mobile/i18n/nl.json` | إضافة 17 مفتاح ناقص إلى قسم `verifyCard` باللغة الهولندية |
| `BACKLOG.md` | إضافة المهمة #26 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/mobile-i18n-verifycard-missing-keys-2026-12-31.md` | توثيق walkthrough لهذه المهمة (هذا الملف) |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

بما أن هذه المهمة تركز على ملفات الترجمة (`mobile/i18n/`)، يمكن اختبارها عبر:

1. **تشغيل تطبيق الموبايل**: `cd mobile && npm start` ثم التحقق من ظهور نصوص التحقق من بطاقة العضوية بشكل صحيح في شاشة `verifyCard` (التحقق من البطاقة عبر QR أو رقم البطاقة).

2. **تشغيل الفحوصات من جذر المشروع**:
   - `npm run test:run` — جميع الاختبارات ناجحة (636 اختبار).
   - `npx tsc --noEmit` — لا توجد أخطاء TypeScript.
   - `npm run i18n:check` — لا توجد نصوص عربية مباشرة مضافة في كود الويب.

3. **التحقق من صحة JSON**: التأكد من أن ملفات `mobile/i18n/{ar,en,nl}.json` لا تزال صالحة كملفات JSON بعد الإضافة.

**الرابط المباشر للوحة التحكم V2**: `/dashboard/v2/organization` (للتحقق من أن النصوص العربية لا تزال تظهر بشكل صحيح في RTL).

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح** — exit code 0، لا توجد أخطاء TypeScript.

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إنشاء سكريبت تلقائي لمقارنة مفاتيح i18n بين `mobile/i18n/` و `messages/` قبل كل commit للتأكد من عدم وجود مفاتيح مفقودة.
2. إضافة مفاتيح i18n لشاشات الموبايل التي لا تزال مترجمة فقط بالعربية والإنجليزية (مثل شاشات الهولندية الناقصة).
3. توسيع قسم `verifyCard` في الموبايل ليشمل ميزة مسح QR بالكاميرا باستخدام المفاتيح المضافة حديثاً (`scanQrBtn`, `stopCameraBtn`, `cameraHint`, `cameraUnsupported`).

## المهمة التالية المقترحة

مراجعة وتوحيد مفاتيح i18n بين شاشات الموبايل والويب لقسم `serviceQuota` و `pricingCheckout` لضمان التكامل الكامل بين المنصتين.
