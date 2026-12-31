# Delivery Walkthrough — إصلاح مفاتيح i18n الناقصة في لوحة التحكم V2

## أ. ما الذي تم إنجازه بالضبط

1. **إضافة مفتاح `dashboardV2.task.sync`** إلى `messages/ar.json`، `messages/en.json`، `messages/nl.json` تحت قسم `task` — القيمة: "المزامنة" / "Sync" / "Sync".
2. **إضافة مفتاح `dashboardV2.task.tasks`** إلى `messages/ar.json`، `messages/en.json`، `messages/nl.json` تحت قسم `task` — القيمة: "المهام" / "Tasks" / "Taken".
3. **التحقق من مفتاح `dashboardV2.pages.organization.openOfficeWorkspace`**: موجود بالفعل في جميع ملفات الترجمة الثلاث (ar, en, nl) تحت `pages.organization` — لا تعديل مطلوب.
4. **سبب المشكلة**: الكود في `src/app/[locale]/dashboard/v2/page.tsx` السطر 218 يستخدم `t(\`task.\${action.key}\`)` حيث `action.key` يشمل `"tasks"` و `"sync"`، لكن هذه المفاتيح كانت مفقودة تحت قسم `task` في ملفات الترجمة، مما أدى إلى ظهور مفاتيح الترجمة خامّة على لوحة التحكم V2 (`/dashboard/v2` و `/dashboard/v2/organization`).

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `messages/ar.json` | إضافة `task.sync` و `task.tasks` تحت `dashboardV2.task` |
| `messages/en.json` | إضافة `task.sync` و `task.tasks` تحت `dashboardV2.task` |
| `messages/nl.json` | إضافة `task.sync` و `task.tasks` تحت `dashboardV2.task` |
| `BACKLOG.md` | إضافة المهمة #43 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/dashboard-v2-missing-i18n-keys-fix-2026-12-31.md` | توثيق walkthrough لهذه المهمة (هذا الملف) |

**ملاحظة:** لم يتم تعديل أي مكونات React لأن مرجع المفتاح `tp("openOfficeWorkspace")` في `organization/page.tsx` صحيح والمفتاح موجود بالفعل. المشكلة كانت فقط في فقدان مفاتيح `task.sync` و `task.tasks` من ملفات الترجمة.

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. **تشغيل الفحوصات من جذر المشروع**:
   - `npm run test:run` — جميع الاختبارات ناجحة (55 ملف، 636 اختبار).
   - `npx tsc --noEmit` — لا توجد أخطاء TypeScript (exit code 0).
   - `npm run i18n:check` — لا توجد نصوص عربية مباشرة مضافة في كود الويب.

2. **مراجعة الصفحات مباشرة**:
   - فتح `src/app/[locale]/dashboard/v2/page.tsx` والتأكد من أن `t(\`task.\${action.key}\`)` يحل الآن إلى مفاتيح موجودة (`task.tasks` و `task.sync`).
   - فتح `src/app/[locale]/dashboard/v2/organization/page.tsx` والتأكد من أن `tp("openOfficeWorkspace")` يحل إلى المفتاح الموجود.

3. **مراجعة ملفات الترجمة**: فتح `messages/ar.json` و `messages/en.json` و `messages/nl.json` والتأكد من وجود `dashboardV2.task.sync` و `dashboardV2.task.tasks` تحت قسم `task`.

4. **اختبار الصفحات في المتصفح**:
   - زيارة `/ar/dashboard/v2` والتأكد من ظهور "المهام" و "المزامنة" بالعربية بدلاً من المفاتيح الخامّة.
   - زيارة `/en/dashboard/v2` والتأكد من ظهور "Tasks" و "Sync" بالإنجليزية.
   - زيارة `/nl/dashboard/v2` والتأكد من ظهور "Taken" و "Sync" بالهولندية.
   - زيارة `/ar/dashboard/v2/organization` والتأكد من ظهور "فتح مساحة عمل المكتب" بشكل صحيح.

**الرابط المباشر للصفحات**:
- `/[locale]/dashboard/v2` — لوحة التحكم V2 الرئيسية
- `/[locale]/dashboard/v2/organization` — صفحة الهيكل التنظيمي والمكاتب

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح** — exit code 0، لا توجد أخطاء TypeScript.

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إضافة اختبار تلقائي يتحقق من وجود جميع مفاتيح `task.*` المستخدمة في `page.tsx` داخل ملفات الترجمة قبل كل build.
2. إنشاء سكريبت لفحص أي مفاتيح i18n مفقودة في مكونات لوحة التحكم V2 قبل كل commit.
3. مراجعة صفحات لوحة التحكم V2 الأخرى للبحث عن أي مفاتيح i18n ناقصة مشابهة.

## المهمة التالية المقترحة

مراجعة وتدقيق الصفحات المتبقية في `src/app/[locale]/dashboard/v2/` للبحث عن أي مفاتيح i18n ناقصة واستكمال ترجماتها.
