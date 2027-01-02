# BACKLOG — قائمة المهام المتأخرة والمقترحة لمشروع SGN

هذا الملف يسجل جميع المهام المتأخرة والمقترحة لتطوير منصة الجالية السورية في هولندا (S-R-CoreSync-S.G.N). يتم تحديثه عند الانتهاء من كل مهمة أو إضافة مهام جديدة.

---

## 📋 المهام المكتملة (Done)

| # | المهمة | الحالة | التاريخ |
|---|--------|--------|---------|
| 1 | إصلاح عداد المتطوعين في `/dashboard/v2/volunteers` (visible.length بدلاً من total) | ✅ مكتمل | 29 كانون الأول 2026 |
| 2 | توحيد فحص الصلاحيات في `GET /api/volunteer-requests` باستخدام `isAdmin()` | ✅ مكتمل | 29 كانون الأول 2026 |
| 3 | إصلاح فلتر الأعضاء الافتراضي في `/dashboard/v2/members` (all بدلاً من pending) | ✅ مكتمل | 29 كانون الأول 2026 |
| 4 | إصلاح HTTP 500 في `/api/organization/assignments` (إضافة try/catch) | ✅ مكتمل | 29 كانون الأول 2026 |
| 5 | تحديث AGENTS.md بالهيكل الجديد المكون من 10 أقسام | ✅ مكتمل | 29 كانون الأول 2026 |
| 6 | إضافة تحويل دائم 301 للنطاق sy-nl.org → sy-nl.com في src/proxy.ts | ✅ مكتمل | 31 كانون الأول 2026 |
| 7 | تحسين لوحة التحكم V2: الشريط الجانبي، RBAC، RTL، التحميل، الأخطاء، التجاوب، الوضع الليلي | ✅ مكتمل | 31 كانون الأول 2026 |
| 8 | تحسين صفحة الأعضاء V2: فلتر افتراضي all، ربط المتطوعين، تصدير CSV مع UTF-8 BOM للمشرفين فقط، RBAC، i18n | ✅ مكتمل | 31 كانون الأول 2026 |
| 8b | إضافة دعم للغة الهولندية في تطبيق الموبايل | ✅ مكتمل | 2 كانون الثاني 2027 |
| 9 | تحسين قسم المتطوعين V2: العداد (visible.length)، الفلاتر، RBAC، try/catch، i18n، اختبار تلقائي للعداد | ✅ مكتمل | 31 كانون الأول 2026 |
| 10 | إضافة مؤشر تحميل (loading state) عند حفظ المهام التنظيمية في `/dashboard/v2/organization` | ✅ مكتمل | 31 كانون الأول 2026 |
| 11 | إضافة التحقق من صحة البيانات (validation) على مستوى الواجهة الأمامية قبل إرسال طلب حفظ المهمة | ✅ مكتمل | 31 كانون الأول 2026 |
| 12 | تحسين قسم المحتوى V2: تصدير CSV للمقالات مع UTF-8 BOM و RBAC، زر تصدير في شريط الأدوات | ✅ مكتمل | 31 كانون الأول 2026 |
| 13 | تحسين أداء مزامنة فيسبوك: إزالة الاستدعاء المزدوج لـ Graph API في src/lib/sync/facebook.ts | ✅ مكتمل | 31 كانون الأول 2026 |
| 14 | تحديث النطاق sy-nl.org → sy-nl.com في src/lib/sync/types.ts DEFAULT_SOURCES | ✅ مكتمل | 31 كانون الأول 2026 |
| 15 | تأمين مسارات API لوحة التحكم V2: توحيد RBAC، try/catch، i18n، أكواد HTTP صحيحة | ✅ مكتمل | 31 كانون الأول 2026 |
| 16 | مراجعة وجاهزية لوحة التحكم V2 والقسم 7: i18n، الجودة، ونشر Coolify | ✅ مكتمل | 31 كانون الأول 2026 |
| 17 | تأمين صفحات /dashboard/v2/* ومسارات API الأعضاء والتنظيم: RBAC مركزي عبر isAdmin()، 401/403، try/catch | ✅ مكتمل | 31 كانون الأول 2026 |
| 18 | إصلاح الروابط المكسورة وRTL وi18n في لوحة التحكم V2 (Phase 2): استبدال /api/members/email-broadcast بـ /api/members/whatsapp-broadcast، إزالة dir="ltr" من رسم النشاط، نقل نصوص التقرير الأسبوعي إلى مفاتيح ترجمة | ✅ مكتمل | 31 كانون الأول 2026 |
| 19 | مزامنة ترحيلات SQL على قاعدة الاختبار المحلية (prisma/test.db): إضافة ملف 0019_post_telegram_message_id.sql لعمود telegramMessageId في جدول Post، حل مشكلة missing column في api-routes.test.ts | ✅ مكتمل | 31 كانون الأول 2026 |
| 20 | تنظيف النطاق والانتقال من Vercel إلى Coolify و sy-nl.com: إزالة الروابط الصلبة (hardcoded) لـ sgn-drab.vercel.app واستبدالها بـ https://www.sy-nl.com، إزالة افتراضات VERCEL / VERCEL_ENV واستبدالها بـ NODE_ENV === "production"، إضافة sy-nl.com إلى next.config.mjs remotePatterns، تحديث docker-compose.yml لـ Coolify، تحديث mobile/constants/config.ts و mobile/scripts/set-env.ts | ✅ مكتمل | 31 كانون الأول 2026 |
| 21 | تنظيف متغيرات البيئة للإنتاج على Coolify: تحديث .env.example بمتغيرات الإنتاج الإلزامية (NEXTAUTH_SECRET, ENCRYPTION_SECRET, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, REDIS_URL, REDIS_TOKEN, CRON_SECRET, SGN_ADMIN_SECRET, MOBILE_TOKEN_SECRET, NEXT_PUBLIC_APP_URL, NEXTAUTH_URL) وتوثيق NEXT_PUBLIC_SITE_URL، نقل متغيرات Vercel الخاصة (VERCEL, VERCEL_URL, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_TOKEN, BLOB_READ_WRITE_TOKEN) إلى قسم "سابق/خاص بـ Vercel" | ✅ مكتمل | 31 كانون الأول 2026 |
| 22 | استبدال مراجع process.env.VERCEL_* المتبقية في src/lib/ai/chat.ts بـ SITE_URL من src/lib/site.ts (بديل محايد للمنصة Coolify) مع الحفاظ على دعم نطاقات Vercel Storage (.vercel-storage.com) | ✅ مكتمل | 31 كانون الأول 2026 |
| 23 | استبدال مراجع Vercel CLI و process.env.VERCEL_* المتبقية في scripts/ بمنطق محايد يدعم Coolify: تحديث scripts/20-renew-facebook-token.mjs لدعم COOLIFY_API_URL + COOLIFY_TOKEN، استبدال فحص حالة Vercel في scripts/19-ship.mjs بفحص عام لأي مزود نشر، استبدال عناوين Vercel الافتراضية بـ SITE_URL في scripts/check-vision-provider.mjs و scripts/25-check-svg-language.mjs، إزالة Boolean(process.env.VERCEL) من scripts/31-migrate.mjs | ✅ مكتمل | 31 كانون الأول 2026 |
| 24 | تدقيق وتنظيف مراجع Vercel في دليل mobile/: تأكيد خلو كود المصدري من أي مراجع Vercel (0 نتائج)، تعديل سطر توثيقي في mobile/README.md من "(Vercel)" إلى "(Production)" لجعله محايد للمنصة، تشغيل npx tsc --noEmit بنجاح | ✅ مكتمل | 31 كانون الأول 2026 |
| 25 | تدقيق ومواءمة مفاتيح i18n بين mobile/i18n/ و messages/: مقارنة المفاتيح عبر ثلاث لغات (ar, en, nl) باستخدام compare-i18n.mjs، إصلاح نص عربي تالف (mojibake) في mobile/i18n/ar.json (lines 1129-1133)، إصلاح خطأ إملائي هولندي في mobile/i18n/nl.json (line 23: "On duidelijk" → "Onduidelijk") | ✅ مكتمل | 31 كانون الأول 2026 |
| 26 | إضافة مفاتيح i18n الناقصة لقسم verifyCard في mobile/i18n/{ar,en,nl}.json (17 مفتاح: backHome, partnerBadge, subtitle, checkingBtn, scanQrBtn, stopCameraBtn, cameraHint, cameraUnsupported, membershipTypeLabel, issueDateLabel, statusLabel, discountEligible, notEligible, notFoundMessage, partnerOnlyTitle, partnerOnlyDesc, partnerCodeLabel) مع الحفاظ على أقسام membership و paidMembership و membershipCard كما هي | ✅ مكتمل | 31 كانون الأول 2026 |
| 27 | تدقيق ومواءمة مفاتيح i18n لقسمي serviceQuota و pricingCheckout بين mobile/i18n/ و messages/ (ar, en, nl) — القسمان متطابقان تماماً، لا مفاتيح ناقصة، لا تعديلات مطلوبة | ✅ مكتمل | 31 كانون الأول 2026 |
| 28 | تدقيق ومواءمة مفاتيح i18n لأقسام communityMap و briefScanner و marktplaats بين mobile/i18n/ و messages/ (ar, en, nl) — إضافة المفاتيح الناقصة إلى messages/{ar,en,nl}.json مع الحفاظ على القيم العربية والإنجليزية والهولندية الأصلية | ✅ مكتمل | 31 كانون الأول 2026 |
| 29 | تدقيق استخدام مفاتيح communityMap و briefScanner و marktplaats في src/ (بما في ذلك لوحة التحكم V2) والتأكد من proper i18n/RTL rendering — جميع المراجع صحيحة، لا نصوص عربية صلبة، لا مراجع في لوحة التحكم V2، جميع الفحوصات نجحت | ✅ مكتمل | 31 كانون الأول 2026 |
| 30 | تدقيق ومواءمة مفاتيح i18n لأقسام communityMap و briefScanner و marktplaats بين mobile/i18n/ و messages/ (ar, en, nl) — جميع المفاتيح موجودة ومتوافقة تماماً، لا مفاتيح ناقصة في mobile/i18n/، لا تعديلات مطلوبة على ملفات i18n، جميع الفحوصات نجحت (web + mobile typecheck) | ✅ مكتمل | 31 كانون الأول 2026 |
| 31 | تدقيق واستبدال السلاسل الصلبة (hardcoded UI strings) في src/app/[locale]/marktplaats/page.tsx و src/app/[locale]/services/page.tsx بمفاتيح i18n — جميع النصوص تستخدم بالفعل مفاتيح t("...")/ts("...")/tsq("...")/tm("...") وموجودة في messages/{ar,en,nl}.json، لا تعديلات مطلوبة على الكود، جميع الفحوصات نجحت | ✅ مكتمل | 31 كانون الأول 2026 |
| 43 | إصلاح مفاتيح i18n الناقصة في لوحة التحكم V2: `dashboardV2.task.sync` و `dashboardV2.task.tasks` في messages/{ar,en,nl}.json | ✅ مكتمل | 31 كانون الأول 2026 |
| 44 | التحقق من مفاتيح i18n الديناميكية في بطاقات "يحتاج انتباهك" في لوحة التحكم V2 (`task.*`، `kpi.*`، `aiHubCards.*`) في messages/{ar,en,nl}.json — جميع المفاتيح موجودة ومترجمة، لا مفاتيح خام (raw/underscore)، جميع الفحوصات نجحت (test:run + typecheck + i18n:check) | ✅ مكتمل | 1 كانون الثاني 2027 |
| 45 | إصلاح أخطاء UX/i18n/التوجيه في لوحة التحكم V2: إضافة أداة تبديل اللغة (ar/en/nl) في الرأس والشريط الجانبي، إصلاح مفاتيح i18n الناقصة (openOfficeWorkspace، officeNotFound، failedToLoadOffice)، إصلاح رابط "المكتب غير موجود" (404)، إصلاح روابط قائمة الإشعارات لاستخدام Link من @/i18n/routing، تمييز عنصر التنقل النشط للمسار الحالي، إنشاء صفحة المكاتب المفقودة (offices/page.tsx) | ✅ مكتمل | 1 كانون الثاني 2027 |
| 46 | إصلاح مفاتيح i18n الخام (raw) في `/dashboard/v2/organization` و `/dashboard/v2/offices`: تصحيح مسارات `openOfficeWorkspace` و `breadcrumbOrganization` لتطابق nesting الفعلي في messages/{ar,en,nl}.json، واستخدام مفتاح عنوان صفحة مناسب لـ offices بدلاً من `openOfficeWorkspace` | ✅ مكتمل | 1 كانون الثاني 2027 |
| 47 | إصلاح nesting مفتاح `dashboardV2.pages.organization.offices.openOfficeWorkspace` في messages/ar.json: نقل `offices` ليكون ابنةً لـ `organization` (مثل en.json و nl.json)، وإضافة فاصلة بعد `"openOfficeWorkspace"`، وتعديل أقواس الإغلاق لـ `validation` و `organization` و `offices` لتصحيح raw key على `/ar/dashboard/v2/organization` و `/ar/dashboard/v2/offices` | ✅ مكتمل | 1 كانون الثاني 2027 |
| 49 | توثيق واجهة API في `docs/api/` (README، authentication، endpoints): استبدال رابط الإنتاج Vercel (`https://sgn-drab.vercel.app/api`) برابط Coolify (`https://www.sy-nl.com/api`)، وتعريب كلمة `covering` إلى `وتغطي` في المقدمة | ✅ مكتمل | 2 كانون الثاني 2027 |
| 9 | إضافة تصدير البيانات إلى CSV/Excel (المهام والمالية) — أداة تصدير مشتركة (src/lib/export.ts)، مسارات API (CSV + XLSX)، أزرار واجهة المستخدم، UTF-8 BOM، RBAC، i18n للثلاث لغات | ✅ مكتمل | 2 كانون الثاني 2027 |
| 11 | تحسين محركات البحث (SEO) للصفحات العامة (ar, en, nl) — إضافة generateMetadata للصفحة الرئيسية، عنا، الأحداث، التبرعات مع hreflang alternates، Open Graph، Twitter cards، JSON-LD Organization، ومفاتيح i18n في messages/{ar,en,nl}.json | ✅ مكتمل | 2 كانون الثاني 2027 |

---

## ⏳ المهام الجارية (In Progress)

| # | المهمة | الأولوية | الملاحظات |
|---|--------|---------|-----------|
| — | — | — | لا توجد مهام جارية حالياً |

---

## 📌 المهام المقترحة (Todo)

### عالية الأولوية

| # | المهمة | الوصف | القسم المتأثر |
|---|--------|-------|-------------|

### متوسطة الأولوية

| # | المهمة | الوصف | القسم المتأثر |
|---|--------|-------|-------------|
| 6 | إضافة اختبارات E2E لتدفق العضوية المدفوعة | اختبار شراء وتفعيل العضوية من خلال واجهة المستخدم | الاختبار / الموبايل |

### منخفضة الأولوية

| # | المهمة | الوصف | القسم المتأثر |
|---|--------|-------|-------------|
| 9 | إضافة تصدير البيانات إلى CSV/Excel | إمكانية تصدير قائمة الأعضاء والمقالات والمهام | الويب |
| 10 | إضافة إشعارات الدفع (Push Notifications) للويب | دعم إشعارات المتصفح للمقالات الجديدة | الويب |
---

## 🔄 المهام المتكررة (Recurring)

| # | المهمة | التكرار | المسؤول |
|---|--------|---------|---------|
| R1 | مزامنة الأخبار من المصادر (sy-nl.com، YouTube، Facebook) | كل ساعة | النظام التلقائي |
| R2 | تجديد توكن فيسبوك (كل 60 يوم) | كل 60 يوم | المسؤول التقني |
| R3 | فحص جاهزية الإنتاج (`npm run check:prod`) | قبل كل نشر | فريق النشر |
| R4 | فحص i18n (`npm run i18n:check`) | قبل كل commit | جميع المطورين |
| R5 | فحص TypeScript (`npx tsc --noEmit`) | قبل كل commit | جميع المطورين |

---

## 📝 ملاحظات

- جميع المهام يجب أن تتبع قواعد AGENTS.md (التركيز التام، اللغة العربية، RTL، RBAC، إلخ).
- أي تعديل على `prisma/schema.prisma` يجب أن يقابله ملف SQL جديد في `prisma/sql-migrations/`.
- أي ميزة جديدة يجب إضافتها إلى i18n لكل من الويب والموبايل.
- لا تُعتبر أي مهمة مكتملة إلا بعد تشغيل `npx tsc --noEmit` ودفع التغييرات إلى `main`.
