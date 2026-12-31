# Delivery Walkthrough — تنظيف النطاق والانتقال من Vercel إلى Coolify و sy-nl.com

## أ. ما الذي تم إنجازه بالضبط

1. **إزالة الروابط الصلبة (hardcoded) لـ Vercel:**
   - تم استبدال جميع الروابط الصلبة `https://sgn-drab.vercel.app` بـ `https://www.sy-nl.com` في كود الويب والموبايل والسكريبتات.
   - تم استبدال `sgn-indol.vercel.app` و `sgn-drab.vercel.app` في قائمة الاستثناءات لتنزيل الوسائط بـ `sy-nl.com` في `src/lib/sync/media.ts`.

2. **إزالة افتراضات Vercel الخاصة بالبيئة:**
   - تم استبدال `process.env.VERCEL` و `process.env.VERCEL_ENV` و `process.env.VERCEL_ENV === "production"` بـ `process.env.NODE_ENV === "production"` أو `process.env.NODE_ENV !== "production"` حسب السياق في الملفات التالية:
     - `src/lib/db.ts`
     - `scripts/db.ts`
     - `src/lib/facebook-token.ts`
     - `src/app/api/health/route.ts`
     - `src/app/api/board/align/route.ts`
     - `src/app/api/admin/sync-local-to-turso/route.ts`
     - `scripts/33-migrate-vault-encryption.ts`
     - `src/lib/ai/chat.ts`

3. **تحديث إعدادات النشر (Coolify و Docker):**
   - تم إضافة `sy-nl.com` إلى `remotePatterns` في `next.config.mjs` لدعم تحسين الصور من النطاق الجديد.
   - تم تحديث `NEXTAUTH_URL` و `NEXT_PUBLIC_APP_URL` في `docker-compose.yml` من `http://localhost:3000` إلى `https://www.sy-nl.com`.
   - تم تحديث `mobile/constants/config.ts` و `mobile/scripts/set-env.ts` لاستخدام `www.sy-nl.com` كعنوان إنتاج.
   - تم تحديث `scripts/09-sync-live.ts` و `scripts/inspect-live-site.ts` لاستخدام `https://www.sy-nl.com`.
   - تم تحديث `src/components/dashboard/invitation-dialog.tsx` placeholder إلى `https://www.sy-nl.com/ar/join`.
   - تم تحديث `fix-and-deploy.bat` و `README.md` و `mobile/README.md` و `docs/PRODUCTION-READINESS.md` للروابط الجديدة.

4. **الفحوصات والتحقق:**
   - `prisma/schema.prisma` لم يتم تعديله (لا حاجة لترحيل SQL جديد).
   - تم تشغيل `npm run typecheck` (`tsc --noEmit`) بنجاح — Exit code 0، لا توجد أخطاء TypeScript.
   - تم تشغيل `npm run i18n:check` بنجاح — لا توجد نصوص عربية جديدة مضافة (الحالي: 1651 سطر / خط الأساس: 1659 سطر).

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|-------|
| `src/lib/site.ts` | تغيير FALLBACK من `sgn-drab.vercel.app` إلى `https://www.sy-nl.com` وإزالة منطق Vercel الخاص |
| `src/lib/sync/media.ts` | إزالة نطاقات Vercel من قائمة الاستثناءات وإضافة `sy-nl.com` |
| `mobile/constants/config.ts` | تغيير روابط الإنتاج (BASE_URL, API_URL, WS_URL) إلى `www.sy-nl.com` |
| `scripts/09-sync-live.ts` | تغيير رابط المزامنة إلى `https://www.sy-nl.com/api/sync` |
| `src/components/dashboard/invitation-dialog.tsx` | تغيير placeholder الرابط إلى `https://www.sy-nl.com/ar/join` |
| `src/lib/db.ts` | إزالة `process.env.VERCEL` واستخدام `NODE_ENV === "production"` |
| `scripts/db.ts` | إزالة `process.env.VERCEL` واستخدام `NODE_ENV === "production"` |
| `src/lib/facebook-token.ts` | إزالة `process.env.VERCEL` واستخدام `NODE_ENV !== "production"` |
| `src/app/api/health/route.ts` | إزالة `process.env.VERCEL === "1"` واستخدام `NODE_ENV === "production"` |
| `src/app/api/board/align/route.ts` | إزالة `process.env.VERCEL` واستخدام `NODE_ENV !== "production"` |
| `src/app/api/admin/sync-local-to-turso/route.ts` | إزالة `process.env.VERCEL` واستخدام `NODE_ENV === "production"` |
| `scripts/33-migrate-vault-encryption.ts` | إزالة `Boolean(process.env.VERCEL)` واستخدام `NODE_ENV === "production"` |
| `src/lib/ai/chat.ts` | إزالة `process.env.VERCEL_ENV === "production"` واستخدام `NODE_ENV === "production"` |
| `next.config.mjs` | إضافة `sy-nl.com` إلى `remotePatterns` لتحسين الصور |
| `docker-compose.yml` | تحديث `NEXTAUTH_URL` و `NEXT_PUBLIC_APP_URL` إلى `https://www.sy-nl.com` |
| `scripts/inspect-live-site.ts` | تغيير رابط الفحص إلى `https://www.sy-nl.com/` |
| `mobile/scripts/set-env.ts` | تغيير `PRODUCTION_URL` إلى `www.sy-nl.com` |
| `fix-and-deploy.bat` | تحديث رسالة الإخراج إلى `www.sy-nl.com` |
| `README.md` | تحديث روابط الإنتاج من `sgn-drab.vercel.app` إلى `www.sy-nl.com` |
| `mobile/README.md` | تحديث رابط API الإنتاجي |
| `docs/PRODUCTION-READINESS.md` | تحديث `NEXT_PUBLIC_APP_URL` و `NEXTAUTH_URL` إلى `https://www.sy-nl.com` |
| `BACKLOG.md` | إضافة المهمة المكتملة إلى قسم "المهام المكتملة" |
| `docs/walkthroughs/migration-cleanup-coolify-sy-nl-com-2026-12-31.md` | إنشاء Delivery Walkthrough لهذه المهمة |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط: `https://www.sy-nl.com/dashboard/v2` (بعد النشر على Coolify)
2. تأكد من ظهور جميع أقسام لوحة التحكم V2 باللغة العربية (RTL) مع ترجمة صحيحة لكل المفاتيح.
3. تأكد من عدم وجود أي روابط صلبة تشير إلى `sgn-drab.vercel.app` في واجهة المستخدم أو كود المصدر.
4. تأكد من عمل جميع الصفحات الفرعية: `/dashboard/v2/members`, `/dashboard/v2/volunteers`, `/dashboard/v2/organization`, `/dashboard/v2/tasks`, `/dashboard/v2/settings`, إلخ.
5. تأكد من أن RBAC يعمل بشكل صحيح لكل الأدوار (PRESIDENT, TECH_SUPERVISOR, DELEGATED_OWNER).
6. تأكد من أن النشر على Coolify يعمل للنطاق `https://www.sy-nl.com` دون أخطاء.
7. تأكد من أن تحميل الوسائط (الصور) يعمل من النطاق `sy-nl.com` دون إعادة تنزيل غير ضرورية.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**نجح بدون أخطاء** (Exit code 0).

## ه. نتيجة فحص i18n (`npm run i18n:check`)

**نجح** — لا توجد نصوص عربية جديدة مضافة (الحالي: 1651 سطر / خط الأساس: 1659 سطر).

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إعداد متغيرات البيئة الإلزامية في لوحة Coolify قبل النشر للإنتاج (`NEXTAUTH_SECRET`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `REDIS_URL`, `REDIS_TOKEN`, إلخ).
2. إضافة متغير `NEXTAUTH_URL=https://www.sy-nl.com` في لوحة Coolify لضمان عمل NextAuth بشكل صحيح.
3. إعداد Redis (`REDIS_URL` + `REDIS_TOKEN`) في Coolify لحد الطلبات المشترك بين نسخ النشر.

## المهمة التالية المقترحة

الدفع بالتغييرات إلى فرع `main` على GitHub والتحقق من النشر على الرابط الحي `https://www.sy-nl.com`.
