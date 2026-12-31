# Delivery Walkthrough — مزامنة ترحيلات SQL على قاعدة الاختبار المحلية

## ما تم إنجازه بالضبط

1. **إنشاء ملف SQL ترحيل جديد**: `prisma/sql-migrations/0019_post_telegram_message_id.sql`
   - يضيف عمود `telegramMessageId TEXT` إلى جدول `Post`
   - العمود موجود في `prisma/schema.prisma` (السطر 163) ولكن لم يكن له ملف ترحيل سابق
   - الملف يتبع نمط الترحيلات الموجودة في المشروع (idempotent، تعليق توضيحي بالعربية)

2. **تطبيق الترحيل على قاعدة الاختبار المحلية**: `prisma/test.db`
   - تم نسخ `prisma/dev.db` إلى `prisma/test.db` كأساس
   - تم تشغيل `node scripts/31-migrate.mjs` مع `DATABASE_URL="file:./prisma/test.db"`
   - تم تطبيق جميع 29 ملف ترحيل بما في ذلك `0019_post_telegram_message_id.sql`
   - لم يتم تعديل `prisma/schema.prisma` ولم يتم لمس قواعد بيانات الإنتاج

3. **تشغيل الاختبارات**: جميع 636 اختبار نجح (55 ملف، 0 فاشل)
   - `api-routes.test.ts`: 13/13 نجح (كان يفشل سابقًا بسبب missing column `telegramMessageId`)

4. **فحوصات الجودة**:
   - `npx tsc --noEmit` (via `npm run typecheck`): نجح بدون أخطاء TypeScript
   - `npm run i18n:check`: نجح — لا توجد نصوص عربية مباشرة جديدة

## قائمة الملفات المعدلة أو المنشأة

| الملف | السبب |
|-------|-------|
| `prisma/sql-migrations/0019_post_telegram_message_id.sql` | إضافة عمود `telegramMessageId` إلى جدول `Post` |
| `prisma/test.db` | قاعدة بيانات اختبار محلية محدثة مع جميع الترحيلات |
| `BACKLOG.md` | تسجيل المهمة المكتملة في قائمة المهام المتأخرة |

## كيفية الاختبار والتحقق

1. **التحقق من وجود العمود في قاعدة الاختبار**:
   ```bash
   set DATABASE_URL=file:./prisma/test.db
   node scripts/31-migrate.mjs --status
   ```
   يجب أن يظهر `0019_post_telegram_message_id.sql` كمطبَّب (✅).

2. **تشغيل اختبار API Routes**:
   ```bash
   set DATABASE_URL=file:./prisma/test.db
   npm run test:run -- src/lib/__tests__/api-routes.test.ts
   ```
   النتيجة المتوقعة: 13/13 اختبار نجح.

3. **تشغيل جميع الاختبارات**:
   ```bash
   set DATABASE_URL=file:./prisma/test.db
   npm run test:run
   ```
   النتيجة المتوقعة: 636/636 اختبار نجح.

4. **فحص TypeScript**:
   ```bash
   npm run typecheck
   ```
   النتيجة المتوقعة: لا توجد أخطاء.

5. **فحص i18n**:
   ```bash
   npm run i18n:check
   ```
   النتيجة المتوقعة: لا توجد نصوص عربية مباشرة جديدة.

## نتيجة فحص الأخطاء (`npx tsc --noEmit`)

✅ نجح بدون أخطاء TypeScript.

## الروابط التنفيذية

- ملف الترحيل: `prisma/sql-migrations/0019_post_telegram_message_id.sql`
- قاعدة الاختبار: `prisma/test.db`
- سكربت الترحيل: `scripts/31-migrate.mjs`
- BACKLOG.md: تم تحديثه لتسجيل المهمة المكتملة (البند #19)

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار