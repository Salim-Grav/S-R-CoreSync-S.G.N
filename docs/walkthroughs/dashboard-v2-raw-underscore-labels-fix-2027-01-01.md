# Delivery Walkthrough — التحقق من مفاتيح i18n في بطاقات "يحتاج انتباهك" في لوحة التحكم V2

## أ. ما الذي تم إنجازه بالضبط

1. **التحقق من جميع مفاتيح `task.*` الديناميكية** في `messages/ar.json`، `messages/en.json`، `messages/nl.json` تحت قسم `dashboardV2.task`:
   - `task.approvals`: "طلبات انتساب بانتظار المراجعة" / "Membership requests pending" / "Lidmaatschapsaanvragen wachtend"
   - `task.messages`: "رسائل واستفسارات" / "Messages and inquiries" / "Berichten en vragen"
   - `task.posts`: "مقالات منشورة" / "Published posts" / "Gepubliceerde berichten"
   - `task.sync`: "المزامنة" / "Sync" / "Sync"
   - `task.tasks`: "المهام" / "Tasks" / "Taken"

2. **التحقق من جميع مفاتيح `kpi.*` الديناميكية** تحت قسم `dashboardV2.kpi`:
   - `kpi.members`: "الأعضاء المسجلون" / "Registered members" / "Geregistreerde leden"
   - `kpi.views`: "مشاهدات المحتوى" / "Content views" / "Contentweergaven"
   - `kpi.volunteers`: "المتطوعون" / "Volunteers" / "Vrijwilligers"
   - `kpi.posts`: "المقالات" / "Posts" / "Berichten"

3. **التحقق من جميع مفاتيح `aiHubCards.*`** تحت قسم `dashboardV2.aiHubCards`:
   - `content`، `comments`، `messages`، `identity` — جميعها موجودة ومترجمة في اللغات الثلاث.

4. **التحقق من الكود في `src/app/[locale]/dashboard/v2/page.tsx`**:
   - السطر 218: `t(\`task.\${action.key}\`)` — يستخدم مفاتيح `task.*` الموجودة.
   - السطر 250: `t(\`kpi.\${kpi.key}\`)` — يستخدم مفاتيح `kpi.*` الموجودة.
   - السطور 289-298: `t(\`aiHubCards.\${card.key}.title\`)` و `t(\`aiHubCards.\${card.key}.note\`)` — يستخدم مفاتيح `aiHubCards.*` الموجودة.

5. **النتيجة**: لا توجد مفاتيح خام (raw/underscore) أو غير مترجمة في بطاقات "يحتاج انتباهك" (`يحتاج انتباهك`) في لوحة التحكم V2. جميع المفاتيح موجودة ومترجمة بالفعل في اللغات الثلاث (ar, en, nl). آخر كوميت (d647bc2) كان قد أضاف المفاتيح الناقصة `sync` و `tasks`.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `BACKLOG.md` | إضافة المهمة #44 إلى قائمة المهام المكتملة — التحقق من مفاتيح i18n الديناميكية في بطاقات "يحتاج انتباهك" |
| `docs/walkthroughs/dashboard-v2-raw-underscore-labels-fix-2027-01-01.md` | توثيق walkthrough لهذه المهمة (هذا الملف) |

**ملاحظة:** لم يتم تعديل أي ملفات كود أو ملفات ترجمة لأن جميع المفاتيح موجودة ومترجمة بالفعل. لا توجد تغييرات كودية مطلوبة.

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. **تشغيل الفحوصات من جذر المشروع**:
   - `npm run test:run` — جميع الاختبارات ناجحة (55 ملف، 636 اختبار).
   - `npx tsc --noEmit` (via `npm run typecheck`) — لا توجد أخطاء TypeScript (exit code 0).
   - `npm run i18n:check` — لا توجد نصوص عربية مباشرة مضافة في كود الويب.

2. **مراجعة الكود مباشرة**:
   - فتح `src/app/[locale]/dashboard/v2/page.tsx` والتأكد من أن `t(\`task.\${action.key}\`)` في السطر 218 يحل إلى مفاتيح موجودة (`task.approvals`، `task.messages`، `task.tasks`، `task.sync`).
   - فتح `src/app/[locale]/dashboard/v2/page.tsx` والتأكد من أن `t(\`kpi.\${kpi.key}\`)` في السطر 250 يحل إلى مفاتيح موجودة (`kpi.members`، `kpi.views`، `kpi.volunteers`، `kpi.posts`).
   - فتح `src/app/[locale]/dashboard/v2/page.tsx` والتأكد من أن `t(\`aiHubCards.\${card.key}.title\`)` و `t(\`aiHubCards.\${card.key}.note\`)` في السطور 289-298 تحل إلى مفاتيح موجودة.

3. **مراجعة ملفات الترجمة**: فتح `messages/ar.json` و `messages/en.json` و `messages/nl.json` والتأكد من وجود جميع مفاتيح `task.*` و `kpi.*` و `aiHubCards.*` تحت أقسامها المقابلة.

4. **اختبار الصفحات في المتصفح**:
   - زيارة `/ar/dashboard/v2` والتأكد من ظهور بطاقات "يحتاج انتباهك" بالعربية الصحيحة (مثل: "طلبات انتساب بانتظار المراجعة"، "رسائل واستفسارات"، "المهام"، "المزامنة") بدلاً من المفاتيح الخامّة.
   - زيارة `/en/dashboard/v2` والتأكد من ظهور البطاقات بالإنجليزية.
   - زيارة `/nl/dashboard/v2` والتأكد من ظهور البطاقات بالهولندية.

**الرابط المباشر للصفحة**: `/[locale]/dashboard/v2` — لوحة التحكم V2 الرئيسية، قسم "يحتاج انتباهك" (Needs your attention).

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح** — exit code 0، لا توجد أخطاء TypeScript.

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إضافة اختبار تلقائي يتحقق من وجود جميع مفاتيح `task.*` و `kpi.*` و `aiHubCards.*` المستخدمة في `page.tsx` داخل ملفات الترجمة قبل كل build.
2. إنشاء سكريبت لفحص أي مفاتيح i18n مفقودة في مكونات لوحة التحكم V2 قبل كل commit.
3. مراجعة صفحات لوحة التحكم V2 الأخرى للبحث عن أي مفاتيح i18n ناقصة مشابهة.

## المهمة التالية المقترحة

مراجعة وتدقيق الصفحات المتبقية في `src/app/[locale]/dashboard/v2/` للبحث عن أي مفاتيح i18n ناقصة واستكمال ترجماتها.
