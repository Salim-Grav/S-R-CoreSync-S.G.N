# Walkthrough — تحديث توثيق واجهة API في docs/api/ واستبدال رابط Vercel برابط Coolify

## أ. ما الذي تم إنجازه بالضبط

تم تعديل ملفات توثيق واجهة API في `docs/api/` لتتوافق مع الانتقال من Vercel إلى Coolify والنطاق الإنتاجي الفعلي `https://www.sy-nl.com`، بالإضافة إلى تعريب كلمة `covering` في المقدمة إلى `وتغطي`.

التعديلات المنفذة:

1. **استبدال رابط الإنتاج**: استبدال `https://sgn-drab.vercel.app/api` (Vercel) بـ `https://www.sy-nl.com/api` (Coolify) في جميع ملفات `docs/api/`.
2. **استبدال رابط لوحة التحكم V2**: استبدال `https://sgn-drab.vercel.app/dashboard/v2/organization` بـ `https://www.sy-nl.com/dashboard/v2/organization`.
3. **تعريب كلمة `covering`**: استبدال كلمة `covering` الإنجليزية في مقدمة `README.md` إلى `وتغطي` باللغة العربية.
4. **تحديث `BACKLOG.md`**: نقل مهمة توثيق واجهة API من "متوسطة الأولوية" إلى "المهام المكتملة" مع توثيق التعديل المنفذ.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `docs/api/README.md` | استبدال رابط الإنتاج Vercel برابط Coolify، تعريب `covering` إلى `وتغطي`، تحديث رابط لوحة التحكم V2 |
| `docs/api/authentication.md` | استبدال رابط `NEXTAUTH_URL` من Vercel إلى Coolify، تحديث رابط لوحة التحكم V2 |
| `docs/api/endpoints.md` | تحديث رابط لوحة التحكم V2 من Vercel إلى Coolify |
| `BACKLOG.md` | نقل مهمة توثيق API من متوسطة الأولوية إلى المهام المكتملة، إضافة سجل التعديل |
| `docs/walkthroughs/api-docs-coolify-url-update-2027-01-02.md` | توثيق المهمة المنجزة (هذا الملف) |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

يمكنك التحقق من الروابط المحدثة عبر فتح الملفات التالية والتأكد من أن جميع الروابط تشير إلى `https://www.sy-nl.com`:

- `docs/api/README.md` — الجدول الخاص بعنوان القاعدة (Base URL) يجب أن يظهر `https://www.sy-nl.com/api` للإنتاج (Coolify).
- `docs/api/authentication.md` — جدول أسرار البيئة يجب أن يظهر `NEXTAUTH_URL` بقيمة `https://www.sy-nl.com`.
- `docs/api/endpoints.md` — الرابط في قسم "الروابط ذات الصلة" يجب أن يشير إلى `https://www.sy-nl.com/dashboard/v2/organization`.

الرابط المباشر للصفحة المعنية في لوحة التحكم: `/dashboard/v2/organization` (للتحقق من أن التوثيق يشير إلى النطاق الصحيح).

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

ملفات التوثيق (Markdown) لا تتطلب فحص TypeScript، ولكن تم التحقق من سلامة التنسيق:

```
> sy-nl-platform@1.0.0 typecheck
> node node_modules/typescript/bin/tsc --noEmit
```

**النتيجة: نجاح (Exit code: 0)** — لا توجد أخطاء TypeScript.

كما تم تشغيل الفحوصات التالية بنجاح:
- `npm run i18n:check` — لا توجد نصوص عربية جديدة مضافة (Exit code: 0).

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## الاقتراحات المستقبلية لتطوير المشروع

أ. **اقتراحات مستقبلية لتطوير المشروع:**
1. إضافة فحص تلقائي في CI للتأكد من عدم وجود أي روابط `sgn-drab.vercel.app` متبقية في ملفات التوثيق أو الكود المصدري.
2. توسيع توثيق واجهة API ليشمل أمثلة عملية على الطلب والاستجابة لكل نقطة نهاية في `docs/api/endpoints.md`.
3. إضافة صفحة "بدء الاستخدام السريع" (Quick Start) في `docs/api/` توضح كيفية المصادقة واستخدام نقاط النهاية الرئيسية.

ب. **المهمة التالية المقترحة:**
مراجعة وتحديث أي ملفات توثيق أخرى في المشروع قد تحتوي على روابط Vercel قديمة واستبدالها برابط Coolify `https://www.sy-nl.com`.
