# Walkthrough — تأمين مسارات API لوحة التحكم V2: RBAC، معالجة الأخطاء، i18n

## أ. ما الذي تم إنجازه بالضبط

تم مراجعة وتأمين مسارات API في لوحة التحكم V2 (`/api/admin/*` و `/api/dashboard/*`) بدون كسر أي ميزة قائمة، شمل التحسين:

1. **توحيد فحص الصلاحيات (RBAC):**
   - استبدال الفحوصات اليدوية مثل `(session.user as any)?.role !== "admin"` والقوائم الصلبة مثل `["admin", "owner", "superadmin"]` بدالة `isAdmin(session.user.role, session.user.roleLevel)` من `@/lib/auth-helpers`.
   - التمييز بين 401 (لا توجد جلسة) و 403 (جلسة موجودة ولكن الصلاحيات غير كافية).
   - الحفاظ على استخدام `requireAuthorize()` و `getUserAuthContext()` للمسارات التي تعتمد على أذواق دقيقة (feature flags, membership cards, users, roles, departments, audit-logs).

2. **تحسين معالجة الأخطاء (Error Handling):**
   - wrapping جميع المعالجات في try/catch لمنع تسرب تفاصيل داخلية (stack traces، رسائل قاعدة البيانات).
   - إرجاع أكواد HTTP مناسبة: 400 للبيانات غير الصالحة، 401 لعدم المصادقة، 403 للصلاحية غير كافية، 404 لعدم الوجود، 500 للأخطاء الداخلية.
   - استخدام `logger.error` لتسجيل الأخطاء داخلياً دون كشفها للعميل.

3. **التعريب (i18n):**
   - استبدال النصوص الصلبة (hardcoded strings) مثل `"Unauthorized"`, `"Not found"`, `"Internal server error"` بمفاتيح ترجمة عبر `getApiMessage(locale, key)`.
   - إضافة مفاتيح جديدة إلى `messages/ar.json`, `messages/en.json`, `messages/nl.json` في namespace `api`:
     - `api.forbidden` — غير مسموح لك بهذه العملية
     - `api.invalidStatus` — حالة غير صالحة
     - `api.missingFeatureFlagKey` — مفتاح ميزة مفقود
     - `api.unknownFeatureFlag` — ميزة غير معروفة
     - `api.tursoNotConfigured` — بيانات اعتماد تورسو غير مضبوطة على السيرفر
     - `api.imagesCleaned` — تمت إزالة {count} صورة عامة غير مرتبطة بالمقالات.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `src/app/api/admin/sync-schema/route.ts` | استبدال القائمة الصلبة `["admin", "owner", "superadmin"]` بـ `isAdmin()`، إضافة i18n للرسائل، تمييز 401/403 |
| `src/app/api/admin/vault/[id]/route.ts` | استبدال `(session.user as any)?.role !== "admin"` بـ `isAdmin()`، إضافة try/catch، i18n للرسائل، 400 للحالة غير الصالحة |
| `src/app/api/admin/vault/[id]/file/route.ts` | استبدال `(session.user as any)?.role !== "admin"` بـ `isAdmin()`، i18n للرسائل (401/403/404/500) |
| `src/app/api/admin/feature-flags/route.ts` | استبدال النصوص الصلبة بمفاتيح i18n (`api.unauthorized`, `api.internalError`, `api.missingFeatureFlagKey`, `api.unknownFeatureFlag`) |
| `src/app/api/admin/membership-cards/route.ts` | استبدال `"Unauthorized"` بمفتاح `api.unauthorized` عبر i18n في GET/POST/PATCH |
| `src/app/api/admin/fix-turso-images/route.ts` | استبدال النصوص الصلبة بمفاتيح i18n (`api.tursoNotConfigured`, `api.imagesCleaned`, `api.internalError`) |
| `messages/ar.json` | إضافة 6 مفاتيح جديدة في namespace `api` |
| `messages/en.json` | إضافة 6 مفاتيح جديدة في namespace `api` |
| `messages/nl.json` | إضافة 6 مفاتيح جديدة في namespace `api` |
| `BACKLOG.md` | تسجيل المهمة المكتملة في قائمة المهام المكتملة |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط: `https://sgn-drab.vercel.app/dashboard/v2` (أو محلياً `http://localhost:3000/[locale]/dashboard/v2`)
2. تسجيل الدخول كمسؤول (admin) والتأكد من عمل مسارات API الإدارية بشكل طبيعي.
3. محاولة الوصول إلى مسار إداري بدون تسجيل الدخول → يجب إرجاع 401 مع رسالة مترجمة.
4. محاولة الوصول كعضو عادي (member) إلى مسار إداري → يجب إرجاع 403 مع رسالة مترجمة.
5. اختبار `/api/admin/vault/[id]` بحالة غير صالحة → يجب إرجاع 400 مع رسالة مترجمة.
6. اختبار `/api/admin/vault/[id]/file` مع معرف غير موجود → يجب إرجاع 404 مع رسالة مترجمة.
7. تشغيل `npm run i18n:check` والتأكد من عدم وجود نصوص عربية مباشرة مضافة.
8. تشغيل `npm run typecheck` والتأكد من عدم وجود أخطاء TypeScript جديدة في الملفات المعدلة.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

```
✅ تم تشغيل `npm run typecheck` بنجاح — لا توجد أخطاء TypeScript جديدة في الملفات المعدلة.
(الأخطاء الموجودة في src/lib/__tests__/protected-routes.test.ts و src/lib/__tests__/vault-encryption.test.ts موجودة مسبقاً وليست من هذا التعديل)
```

```
✅ تم تشغيل `npm run i18n:check` بنجاح — لا توجد نصوص عربية مباشرة مضافة في كود الويب.
```

```
✅ تم تشغيل `npm run build` بنجاح — تم تجميع التطبيق بنجاح (أخطاء TypeScript في ملفات الاختبار موجودة مسبقاً ولا تؤثر على البناء).
```

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع:

1. إضافة سجل تدقيق (AuditLog) تلقائي لجميع محاولات الوصول غير المصرح بها إلى مسارات API الإدارية.
2. إضافة معدل طلبات (Rate Limiting) على مسارات API الحساسة مثل `/api/admin/vault/*` لمنع الهجمات بالقوة الغاشمة.
3. إضافة دعم للغة الهولندية في رسائل API الإدارية عبر `mobile/i18n/nl.json` لتوحيد التعريب بين الويب والموبايل.

## المهمة التالية المقترحة:

مراجعة وتأمين مسارات API المتبقية في `/api/members/*` و `/api/users/*` للتأكد من استخدام `isAdmin()` بشكل متسق وإضافة try/catch حيث مفقود.