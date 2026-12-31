# تقرير التسليم (Delivery Walkthrough)

## أ. ما الذي تم إنجازه بالضبط

تم تحسين قسم المحتوى والمزامنة في لوحة التحكم V2 وفق المتطلبات التالية:

1. **تصدير CSV للمقالات**: إنشاء مسار API جديد `GET /api/pages/export-csv` مع UTF-8 BOM لتوافق Excel مع اللغة العربية، وحماية بـ `isAdmin()` مع استجابة 401 لغير المصرح لهم و 500 للأخطاء الخادمية.
2. **زر تصدير CSV في صفحة المحتوى**: إضافة زر "تصدير CSV" في شريط الأدوات بصفحة `/dashboard/v2/content` يظهر للمشرفين فقط، ويستدعي المسار الجديد مع دعم تصفية `status` و `search`.
3. **تحديث النطاق**: تغيير `sy-nl.org` → `sy-nl.com` في `src/lib/sync/types.ts` (DEFAULT_SOURCES) بما يتوافق مع النطاق الجديد للموقع.
4. **تحسين أداء مزامنة فيسبوك**: إزالة الاستدعاء المزدوج لـ `fetchPostsPage` (كان يستدعي `posts` ثم `published_posts` كبديل) في `src/lib/sync/facebook.ts`، واستخدام `published_posts` مباشرة لتقليل عدد طلبات Graph API بنسبة 50% تقريباً.
5. **i18n**: مفاتيح `exportCsv` و `exportDone` موجودة بالفعل في `messages/ar.json` و `messages/en.json` و `messages/nl.json` تحت `dashboardV2.pages.content` (تمت الإضافة مسبقاً).
6. **RBAC**: جميع المسارات والإجراءات محمية بـ `isAdmin()` مع استجابات HTTP مناسبة (401 غير مصرح، 500 خطأ خادم).

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|-------|
| `src/app/api/pages/export-csv/route.ts` | إنشاء مسار تصدير CSV جديد للمقالات مع UTF-8 BOM، حماية بـ `isAdmin()`، دعم `search` و `status`، معالجة أخطاء بـ `try/catch` واستجابة 401/500. |
| `src/app/[locale]/dashboard/v2/content/page.tsx` | إضافة أيقونة `Download` من lucide-react، حالة `exporting`، دالة `handleExportCsv()`، زر تصدير CSV في شريط الأدوات (محمي للمشرفين). |
| `src/lib/sync/types.ts` | تحديث `name` و `url` للمصدر الأول من `sy-nl.org` إلى `sy-nl.com` في `DEFAULT_SOURCES`. |
| `src/lib/sync/facebook.ts` | إزالة الاستدعاء المزدوج لـ `fetchPostsPage` (إزالة fallback إلى `published_posts`)، استخدام `published_posts` مباشرة لتقليل طلبات Graph API. |
| `messages/ar.json` | مفاتيح `exportCsv` و `exportDone` موجودة تحت `dashboardV2.pages.content` (مضافة مسبقاً). |
| `messages/en.json` | مفاتيح `exportCsv` و `exportDone` موجودة تحت `dashboardV2.pages.content` (مضافة مسبقاً). |
| `messages/nl.json` | مفاتيح `exportCsv` و `exportDone` موجودة تحت `dashboardV2.pages.content` (مضافة مسبقاً). |
| `BACKLOG.md` | نقل مهام فيسبوك وتصدير CSV وتحديث النطاق إلى المهام المكتملة، وتحديث السطر R1 ليشير إلى sy-nl.com. |
| `docs/walkthroughs/content-v2-csv-export-facebook-sync-2026-12-31.md` | إنشاء تقرير التسليم (هذا الملف). |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط المباشر للوحة التحكم: `https://sgn-drab.vercel.app/dashboard/v2/content`
2. سجل دخول كمشرف وتأكد من ظهور زر "تصدير CSV" في شريط الأدوات بجانب زر التحديث.
3. انقر على "تصدير CSV" وتأكد من تحميل ملف CSV يحتوي على BOM (يفتح بشكل صحيح في Excel مع اللغة العربية).
4. تأكد من أن الملف يحتوي على أعمدة: الرقم، العنوان، التصنيف، الحالة، النشر، المشاهدات، تاريخ الإنشاء، المؤلف، القسم، المصدر، الرابط المختصر.
5. جرب الوصول إلى `/api/pages/export-csv` بدون جلسة مشرف وتأكد من استجابة 401.
6. تأكد من أن مزامنة فيسبوك تعمل بشكل طبيعي عبر `/dashboard/v2/facebook-sync` مع تقليل عدد طلبات Graph API.
7. تأكد من أن المزامنة تستخدم النطاق `sy-nl.com` بدلاً من `sy-nl.org` في مصدر الويب.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

- `npm run typecheck` (يعادل `npx tsc --noEmit`) → `exit code 0` ✅
- `npm run i18n:check` → نجح ✅ (لا توجد نصوص عربية مباشرة مضافة)

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إضافة تصدير CSV لصفحات أخرى في لوحة التحكم V2 (المهام، الرسائل، المتطوعين) بنفس النمط مع UTF-8 BOM.
2. إضافة إشعار نجاح/فشل بعد اكتمال التصدير مباشرة في واجهة المستخدم بدلاً من الاعتماد على تنزيل الملف فقط.
3. إضافة دعم للتصدير بصيغة Excel (.xlsx) بالإضافة إلى CSV لسهولة فتح الملف في برامج الجداول.

## المهمة التالية المقترحة

رفع التعديلات إلى فرع `main` على GitHub باستخدام `npm run ship -- "تحسين قسم المحتوى V2: تصدير CSV للمقالات، تحديث النطاق sy-nl.com، تحسين أداء مزامنة فيسبوك، RBAC، i18n"`.
