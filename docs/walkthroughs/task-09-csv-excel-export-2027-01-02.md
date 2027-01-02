# Delivery Walkthrough — المهمة #9: تصدير البيانات إلى CSV/Excel

## أ. ما الذي تم إنجازه بالضبط

تم إضافة ميزة تصدير البيانات إلى CSV و Excel (XLSX) للوحة التحكم V2، مع التركيز على أعلى الجداول قيمة (المهام والمالية)، مع دعم UTF-8 BOM لفتح الملفات العربية بشكل صحيح في Microsoft Excel، واحترام الصلاحيات (RBAC) والفلtres والبحث.

### المكونات الجديدة والمعدلة:

1. **`src/lib/export.ts`** (جديد) — أداة تصدير قابلة لإعادة الاستخدام تحتوي على:
   - `ExportOptions` type: `{ fileName, headers, rows, sheetName? }`
   - `csvCell(value)`: تنظيف خلايا CSV ومنع حقن الصيغ (CSV injection)
   - `generateCsv({ headers, rows })`: توليد محتوى CSV مع BOM (`\uFEFF`) لـ UTF-8
   - `generateXlsx({ headers, rows, sheetName })`: توليد ملف XLSX كBuffer باستخدام مكتبة `xlsx`
   - `buildCsvResponse(csvContent, fileName)`: استجابة NextResponse لـ CSV
   - `buildXlsxResponse(buffer, fileName)`: استجابة NextResponse لـ XLSX

2. **`src/app/api/tasks/export-csv/route.ts`** (جديد) — مسار API لتصدير المهام كـ CSV مع:
   - RBAC عبر `getSessionUser` + `getUserAuthContext` + `isOrganizationManager` / `isAuditReadOnly`
   - فلاتر: `status`, `search`, `unitId`, `planId`
   - رؤوس أعمدة مترجمة عبر `getApiMessage`
   - `\uFEFF` BOM للتوافق مع Excel

3. **`src/app/api/tasks/export/route.ts`** (جديد) — مسار API لتصدير المهام كـ XLSX مع نفس RBAC والفلاتر.

4. **`src/app/[locale]/dashboard/v2/tasks/page.tsx`** (معدل) — إضافة:
   - استيراد أيقونة `Download` من `lucide-react`
   - دالتين `exportCsv()` و `exportXlsx()` تستدعيان مسارات API
   - زرين في شريط الأدوات: "تصدير CSV" و "تصدير Excel" مع حالة التحميل (busy)

5. **`src/app/api/donations/export/route.ts`** (معدل) — تحسين تصدير المالية:
   - استخدام `generateCsv` + `buildCsvResponse` من `src/lib/export.ts`
   - إضافة `\uFEFF` BOM (كان مفقوداً سابقاً)
   - رؤوس أعمدة مترجمة عبر `getApiMessage`
   - الحفاظ على تسجيل عملية التصدير في `AuditLog`

6. **`messages/ar.json`** (معدل) — إضافة 18 مفتاح i18n جديد تحت قسم `export`:
   - `title`, `description`, `priority`, `assignedTo`, `unit`, `plan`, `startDate`, `dueDate`, `recurrence`, `createdAt`
   - `exportCsv`, `exportXlsx`
   - `name`, `email`, `phone`, `amount`, `currency`, `paymentMethod`, `paidAt`

7. **`messages/en.json`** (معدل) — نفس 18 مفتاح بالإنجليزية.

8. **`messages/nl.json`** (معدل) — نفس 18 مفتاح بالهولندية.

9. **`BACKLOG.md`** (معدل) — نقل المهمة #9 من "منخفضة الأولوية" إلى "المكتملة" مع تاريخ 2 كانون الثاني 2027.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | النوع | السبب |
|-------|-------|-------|
| `src/lib/export.ts` | جديد | أداة تصدير مشتركة لـ CSV و XLSX مع BOM ومنع حقن الصيغ |
| `src/app/api/tasks/export-csv/route.ts` | جديد | مسار API لتصدير المهام كـ CSV مع RBAC وفلاتر |
| `src/app/api/tasks/export/route.ts` | جديد | مسار API لتصدير المهام كـ XLSX مع RBAC وفلاتر |
| `src/app/[locale]/dashboard/v2/tasks/page.tsx` | معدل | إضافة أزرار تصدير CSV و Excel في واجهة المستخدم |
| `src/app/api/donations/export/route.ts` | معدل | تحسين تصدير المالية بإضافة BOM ورؤوس مترجمة |
| `messages/ar.json` | معدل | إضافة مفاتيح i18n للتصدير (العربية) |
| `messages/en.json` | معدل | إضافة مفاتيح i18n للتصدير (الإنجليزية) |
| `messages/nl.json` | معدل | إضافة مفاتيح i18n للتصدير (الهولندية) |
| `BACKLOG.md` | معدل | تحديد المهمة #9 كمكتملة |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

### الرابط المباشر للصفحة:
`/dashboard/v2/tasks` — صفحة المهام في لوحة التحكم V2

### خطوات الاختبار:

1. افتح الرابط: `https://sgn-drab.vercel.app/dashboard/v2/tasks` (أو `http://localhost:3000/[locale]/dashboard/v2/tasks` في التطوير)
2. تأكد من تسجيل الدخول كمشرف (admin) أو مدير منظمة أو لجنة رقابة داخلية
3. في شريط الأدوات أعلى الصفحة، ستجد زرين جديدين:
   - **تصدير CSV** — يحمل ملف `tasks.csv` مع BOM UTF-8
   - **تصدير Excel** — يحمل ملف `tasks.xlsx`
4. جرب التصدير مع فلاتر مختلفة (الحالة، البحث، الوحدة، الخطة) وتأكد من أن الملف المحمل يعكس النتائج المفلترة
5. افتح ملف CSV في Microsoft Excel وتأكد من ظهور النص العربي بشكل صحيح (بفضل BOM)
6. لاختبار تصدير المالية: افتح `/dashboard/v2/finance` وانقر على زر "تصدير CSV"

### الروابط المباشرة:
- صفحة المهام: `/dashboard/v2/tasks`
- صفحة المالية: `/dashboard/v2/finance`
- مسار API CSV للمهام: `/api/tasks/export-csv?status=all&search=`
- مسار API XLSX للمهام: `/api/tasks/export?status=all&search=`
- مسار API CSV للمالية: `/api/donations/export`

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

```
✅ نجح الفحص بدون أخطاء TypeScript (Exit code: 0)
```

### نتائج الفحوصات الأخرى:

| الفحص | النتيجة |
|-------|--------|
| `npx tsc --noEmit` | ✅ نجح (0 أخطاء) |
| `npm run test:run` | ✅ نجح (636 اختبار، 55 ملف، جميعها ناجحة) |
| `npm run i18n:check` | ✅ نجح (لا توجد نصوص عربية جديدة مضافة خارج ملفات i18n) |

---

## ✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

### اقتراحات مستقبلية لتطوير المشروع:
1. إضافة تصدير CSV/Excel لبقية جداول لوحة التحكم V2 (الأعضاء، المحتوى، المستخدمين، الإشعارات) باستخدام نفس أداة `src/lib/export.ts`
2. إضافة خيار لتحديد نطاق التاريخ (من تاريخ إلى تاريخ) في فلاتر التصدير
3. إضافة تصدير مجدول تلقائياً (مثلاً إرسال تقرير يومي عبر البريد الإلكتروني)

### المهمة التالية المقترحة:
بدء العمل على المهمة #10 من BACKLOG.md: "إضافة إشعارات الدفع (Push Notifications) للويب — دعم إشعارات المتصفح للمقالات الجديدة"
