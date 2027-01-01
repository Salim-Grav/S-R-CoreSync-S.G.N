# Delivery Walkthrough — إصلاح nesting مفتاح `dashboardV2.pages.organization.offices.openOfficeWorkspace` في `messages/ar.json`

## أ. ما الذي تم إنجازه بالضبط

1. **تشخيص السبب الجذري**: في `messages/ar.json`، كتلة `offices` كانت شقيقةً لـ `organization` بدلاً من أن تكون ابنةً لها، بسبب:
   - السطر 3047: `"openOfficeWorkspace": "افتح مساحة عمل المكتب"` بدون فاصلة في النهاية
   - السطر 3048: `}` (بدون فاصلة) كانت تغلق `validation` بشكل خاطئ
   - السطر 3049: `},` كانت تغلق `organization` قبل أن تبدأ `offices`
   - السطر 3137: `},` كانت تغلق `offices` بشكل خاطئ

   هذا جعل `offices` تظهر على مستوى أعلى من `organization` في `ar.json` فقط، بينما في `en.json` و `nl.json` كانت `offices` ابنةً صحيحةً لـ `organization`.

2. **إصلاح `messages/ar.json`**:
   - السطر 3047: أضيفت فاصلة بعد `"افتح مساحة عمل المكتب"` → `"افتح مساحة عمل المكتب",`
   - السطر 3048: غُيّر `}` إلى `},` (لأن `validation` ليست آخر عنصر في `organization`)
   - السطر 3049: غُيّر `},` إلى `}` (لأن `organization` لا تُغلق هنا — `offices` ما زالت داخلها)
   - السطر 3137: غُيّر `},` إلى `}` (لأن `offices` هي آخر عنصر في `organization`)

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `messages/ar.json` | تصحيح nesting `offices` ليكون ابنةً لـ `organization` مثل `en.json` و `nl.json`، وإصلاح أقواس الإغلاق والفواصل |
| `BACKLOG.md` | إضافة المهمة #47 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/dashboard-v2-ar-offices-nesting-fix-2027-01-01.md` | توثيق walkthrough لهذه المهمة (هذا الملف) |

**ملاحظة:** لم يتم لمس `services`، `marktplaats`، `prisma/schema.prisma`، أو `.env` المحلي.

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. **تشغيل الفحوصات من جذر المشروع**:
   - `npm run test:run` — جميع الاختبارات ناجحة (55 ملف، 636 اختبار).
   - `npx tsc --noEmit` (via `npm run typecheck`) — لا توجد أخطاء TypeScript (exit code 0).
   - `npm run i18n:check` — لا توجد نصوص عربية مباشرة مضافة في كود الويب.

2. **مراجعة ملف الترجمة**: فتح `messages/ar.json` والتأكد من وجود:
   - `dashboardV2.pages.organization.offices.openOfficeWorkspace` (تحت `organization.offices`، وليس شقيقةً لها)
   - `dashboardV2.pages.organization.validation.openOfficeWorkspace` (تحت `organization.validation`)

3. **اختبار الصفحات في المتصفح**:
   - زيارة `/ar/dashboard/v2/organization` والتأكد من ظهور أزرار "افتح مساحة عمل المكتب" بدلاً من المفتاح الخام.
   - زيارة `/ar/dashboard/v2/offices` والتأكد من ظهور عنوان الصفحة "فتح مساحة عمل المكتب" بدلاً من المفتاح الخام.
   - زيارة `/en/dashboard/v2/organization` و `/en/dashboard/v2/offices` للتأكد من الظهور بالإنجليزية.
   - زيارة `/nl/dashboard/v2/organization` و `/nl/dashboard/v2/offices` للتأكد من الظهور بالهولندية.

**الرابط المباشر للصفحة**: `/[locale]/dashboard/v2/organization` و `/[locale]/dashboard/v2/offices`.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح** — exit code 0، لا توجد أخطاء TypeScript.

---

**نتائج الفحوصات:**
- `npm run test:run` — ✅ 55 ملف اختبار، 636 اختبار ناجح.
- `npx tsc --noEmit` — ✅ exit code 0، لا توجد أخطاء TypeScript.
- `npm run i18n:check` — ✅ لا توجد نصوص عربية مباشرة مضافة.
