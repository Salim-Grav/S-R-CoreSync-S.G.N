# Delivery Walkthrough — إصلاح مفاتيح i18n الخام (raw) في `/dashboard/v2/organization` و `/dashboard/v2/offices`

## أ. ما الذي تم إنجازه بالضبط

1. **تشخيص السبب الجذري**: المفاتيح موجودة في `messages/{ar,en,nl}.json` لكنها تحت مسارات nesting مختلفة عن تلك التي تستدعيها الصفحات:
   - `dashboardV2.pages.organization.validation.openOfficeWorkspace` و `dashboardV2.pages.organization.offices.openOfficeWorkspace` — لكن `organization/page.tsx:516` كان يستدعي `tp("openOfficeWorkspace")` أي يبحث عن `dashboardV2.pages.organization.openOfficeWorkspace` (مستوى خاطئ).
   - `dashboardV2.breadcrumbOrganization` — لكن `offices/page.tsx:69,76` كان يستدعي `t("breadcrumbOrganization")` حيث `t = useTranslations("dashboardV2.pages.organization")` أي يبحث عن `dashboardV2.pages.organization.breadcrumbOrganization` (مستوى خاطئ).
   - `offices/page.tsx:77,100` كان يستدعي `tp("openOfficeWorkspace")` حيث `tp = useTranslations("dashboardV2.pages.offices")` أي يبحث عن `dashboardV2.pages.offices.openOfficeWorkspace`، لكن المفتاح موجود تحت `dashboardV2.pages.organization.offices.openOfficeWorkspace`.

2. **إصلاح `src/app/[locale]/dashboard/v2/organization/page.tsx`**:
   - السطر 516: `tp("openOfficeWorkspace")` → `tp("offices.openOfficeWorkspace")` ليشير إلى المسار الصحيح `dashboardV2.pages.organization.offices.openOfficeWorkspace`.

3. **إصلاح `src/app/[locale]/dashboard/v2/offices/page.tsx`**:
   - السطر 38: إضافة `const tRoot = useTranslations("dashboardV2");` للوصول إلى مفتاح `breadcrumbOrganization` في المستوى الجذر.
   - السطر 39: تغيير `tp` namespace من `"dashboardV2.pages.offices"` إلى `"dashboardV2.pages.organization.offices"` ليتطابق مع nesting الفعلي للمفتاح `openOfficeWorkspace`.
   - السطر 70: `t("breadcrumbOrganization")` → `tRoot("breadcrumbOrganization")` (في كتلة الخطأ).
   - السطر 77: `t("breadcrumbOrganization")` → `tRoot("breadcrumbOrganization")` (في V2Shell الرئيسي).
   - السطر 78: `tp("openOfficeWorkspace")` يبقى كما هو ولكن namespace `tp` الآن يشير إلى المسار الصحيح `dashboardV2.pages.organization.offices`.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `src/app/[locale]/dashboard/v2/organization/page.tsx` | تصحيح مسار مفتاح `openOfficeWorkspace` ليشير إلى `offices.openOfficeWorkspace` بدلاً من المستوى المباشر الخاطئ. |
| `src/app/[locale]/dashboard/v2/offices/page.tsx` | إضافة `tRoot` لـ `breadcrumbOrganization`، تصحيح namespace `tp` إلى `dashboardV2.pages.organization.offices`، واستخدام `tRoot` في breadcrumb. |
| `BACKLOG.md` | إضافة المهمة #46 إلى قائمة المهام المكتملة. |
| `docs/walkthroughs/dashboard-v2-raw-i18n-keys-fix-2027-01-01.md` | توثيق walkthrough لهذه المهمة (هذا الملف). |

**ملاحظة:** لم يتم تعديل أي ملفات ترجمة (`messages/*.json`) لأن جميع المفاتيح موجودة ومترجمة بالفعل في اللغات الثلاث (ar, en, nl). لم يتم لمس `services`، `marktplaats`، `prisma/schema.prisma`، أو `.env` المحلي.

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. **تشغيل الفحوصات من جذر المشروع**:
   - `npm run test:run` — جميع الاختبارات ناجحة (55 ملف، 636 اختبار).
   - `npx tsc --noEmit` (via `node "node_modules/typescript/bin/tsc" --noEmit`) — لا توجد أخطاء TypeScript (exit code 0).
   - `npm run i18n:check` — لا توجد نصوص عربية مباشرة مضافة في كود الويب.

2. **مراجعة الكود مباشرة**:
   - فتح `src/app/[locale]/dashboard/v2/organization/page.tsx` والتأكد من أن السطر 516 يستخدم `tp("offices.openOfficeWorkspace")`.
   - فتح `src/app/[locale]/dashboard/v2/offices/page.tsx` والتأكد من أن السطر 38 يضيف `tRoot = useTranslations("dashboardV2")`، والسطر 39 يضبط `tp` namespace على `"dashboardV2.pages.organization.offices"`، والسطور 70 و77 تستخدم `tRoot("breadcrumbOrganization")`.

3. **مراجعة ملفات الترجمة**: فتح `messages/ar.json` و `messages/en.json` و `messages/nl.json` والتأكد من وجود:
   - `dashboardV2.pages.organization.offices.openOfficeWorkspace` (تحت `organization.offices`)
   - `dashboardV2.breadcrumbOrganization` (مستوى جذر `dashboardV2`)

4. **اختبار الصفحات في المتصفح**:
   - زيارة `/ar/dashboard/v2/organization` والتأكد من ظهور أزرار "فتح مساحة عمل المكتب" بدلاً من المفتاح الخام `dashboardV2.pages.organization.openOfficeWorkspace`.
   - زيارة `/ar/dashboard/v2/offices` والتأكد من ظهور عنوان الصفحة "فتح مساحة عمل المكتب" وbreadcrumb "الهيكل التنظيمي" بدلاً من المفاتيح الخامّة.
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
