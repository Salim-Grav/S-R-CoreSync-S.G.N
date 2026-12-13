# دراسة شاملة لمشروع SGN — البنية، الثغرات، صور المقالات، وخطة التطوير

> تاريخ الدراسة: ١٠ كانون الأول ٢٠٢٦ · الفرع: `main` · الإنتاج: `https://sgn-drab.vercel.app`
> نطاق الدراسة: الويب (`src/`)، الموبايل (`mobile/`)، مسارات API، قاعدة البيانات (Turso + Prisma)، المزامنة، i18n، ونظافة المستودع.

---

## ١) البنية العامة (Architecture)

| الطبقة | التقنية | ملاحظات |
|---|---|---|
| الويب | Next.js 16 (App Router) + React 19 + Tailwind | `src/app/[locale]/…` — العربية بلا بادئة، `/en` و`/nl` ببادئة (`localePrefix: as-needed`) |
| الموبايل | Expo / React Native + Expo Router | ٢٨ شاشة، i18n مستقل (`mobile/i18n`)، توكن في `expo-secure-store` |
| الـ API | Route Handlers مشتركة بين الويب والموبايل | نفس `/api/news` يخدم الاثنين |
| قاعدة البيانات | Prisma 7 + Turso (libsql) في الإنتاج، SQLite محلياً | ٥٤ موديلاً، ٨٩٠ سطراً في `schema.prisma` |
| المزامنة | `src/lib/sync/*` — RSS + صفحة sy-nl.org + YouTube + Facebook | كل ساعة عبر GitHub Actions + بعد كل CI ناجح |
| الذكاء الاصطناعي | Groq (نص) + Gemini (رؤية) + Ollama محلياً | الشات/RAG، الترجمة، توصية الهوية |
| النشر | Vercel (`vercel --prod` أو push) | متغيّرات البيئة من اللوحة فقط، `.env` مستثنى |

**المسار الحرج للخبر:** مصدر → `extractor.ts` → ترجمة/تصنيف → `processArticleMedia` → `db-sync.ts` → `Post` (صف لكل لغة، `@@unique([sourceKey, locale])`) → `/api/news` + صفحات `[locale]/news` → `ArticleContent` (HTML) + `resolveImage`/`/api/media` (صور).

---

## ٢) الثغرات الأمنية — مرتّبة بالخطورة

### 🔴 حرجة (تم إصلاحها في هذه الدفعة)

| # | الثغرة | الملف | الأثر | الحالة |
|---|---|---|---|---|
| ١ | **باب خلفي إداري ثابت**: `admin@sy-nl.org` / `admin123` يمنح جلسة `admin` حتى لو فشل الاتصال بالقاعدة (مستخدم وهمي `admin-master-id-2026`) | `src/lib/auth.ts:164-193` | أي قارئ للمستودع يصبح مديراً كاملاً | ✅ أُزيل نهائياً |
| ٢ | **مفتاح تشفير افتراضي منشور** لمستندات الهوية (بطاقات ID في الخزنة) — والمتغيّر `ENCRYPTION_SECRET` غير مضبوط أصلاً في الإنتاج | `src/lib/crypto.ts:5` | فك تشفير وثائق الهوية من المستودع | ✅ أصبح: `ENCRYPTION_SECRET` ← `NEXTAUTH_SECRET`، ورمي خطأ صريح بدل المفتاح المنشور (مع توافق خلفي للفك فقط) |
| ٣ | **IDOR على السيرة الذاتية**: `?token=<User.id>` كان يُقبل كجلسة، و`User.id` مكشوف في `/api/members/services` | `src/app/api/members/[id]/pdf/route.ts:16-32` | تنزيل الاسم/الجوال/الإيميل/ملاحظات العضو الداخلية بلا حساب | ✅ أُزيل؛ جلسة موثّقة فقط |
| ٤ | **تلاعب بسعر الدفع**: `amount` من جسم الطلب يُرسل إلى Mollie كما هو | `src/app/api/payments/create-checkout/route.ts:19` | دفع ٠٫٠١ € لباقة ٤٩ € | ✅ كتالوج `src/lib/payment-plans.ts` + تقييد التبرعات بين ١ و٥٠٠٠ € |

### 🟠 عالية (تم إصلاحها)

| # | الثغرة | الملف | الأثر | الحالة |
|---|---|---|---|---|
| ٥ | **XSS مخزّن في صفحات الهبوط**: `page.content` يُحقن بلا تنقية | `src/app/[locale]/landing/[slug]/page.tsx:84` | سكربت يعمل لكل زائر | ✅ `sanitizeArticleHtml` + تحقّق من لون السمة (منع حقن CSS) |
| ٦ | **تسريب محتوى الأعضاء**: الصفحة تُمرّر `post.content` كاملاً للمتصفح وتُخفيه بالـ CSS فقط | `src/app/[locale]/news/[slug]/page.tsx` | تجاوز الاشتراك من داخل حِزمة الصفحة | ✅ يُمرَّر `""` لغير المسجّلين + أشرطة رمادية بدل النص |
| ٧ | **SSRF + استنزاف في بروكسي الصور**: فحص النطاق الأول فقط مع `redirect: "follow"`، وبلا سقف حجم، و`limitInputPixels: false` | `src/app/api/media/route.ts` | طلب عناوين داخلية + استهلاك ذاكرة/تكلفة | ✅ تحويلات يدوية مع فحص كل مضيف، سقف ١٢MB، تحقّق نوع المحتوى، سقف بكسلات |
| ٨ | **رفع SVG** (يحمل سكربت) وبلا سقف حجم | `src/app/api/upload/route.ts` | XSS مخزّن + استنزاف ذاكرة | ✅ SVG مستبعد + سقف ٥MB |
| ٩ | **IDOR على الإشعارات**: `update({ where: { id } })` بلا تحقّق ملكية | `src/app/api/notifications/route.ts:28` | تعليم إشعارات الآخرين كمقروءة | ✅ `updateMany({ id, userId })` |
| ١٠ | **كشف وجود الحساب** في إعادة تعيين كلمة السر (`404 noAccount`) وعدم إبطال الرموز السابقة | `src/app/api/auth/forgot-password/route.ts:26` | تعداد البريد + تراكم رموز صالحة | ✅ رد موحّد دائماً + إبطال الرموز غير المستخدمة |
| ١١ | **تسريب تفاصيل داخلية** عبر `/api/health` (نص استثناءات DB/Redis/Facebook) | `src/app/api/health/route.ts` | كشف بنية القاعدة وسلوك الخدمات | ✅ التفاصيل فقط بسرّ (`x-cron-secret` / `?secret=`) |
| ١٢ | **الأخطاء البرمجية تُنشر**: `typescript.ignoreBuildErrors: true` | `next.config.mjs:7` | كود غير مُتحقّق منه في الإنتاج | ✅ صار `false` (الفحص نظيف: 0 أخطاء) |
| ١٣ | **لا يوجد CSP/HSTS** | `next.config.mjs` headers | لا دفاع بعمق ضد XSS | ✅ أُضيف `Content-Security-Policy` + `Strict-Transport-Security` |

### 🟡 متوسطة (مسجّلة، بعضها يحتاج قراراً)

1. **تحديد معدّل الطلبات داخل العملية فقط** (`src/lib/rate-limit.ts` Map) — لا يعمل على Serverless متعدّد النسخ، ومسار `/api` مستثنى من الوسيط (`src/proxy.ts` matcher) فالحدّ هناك «كود ميت». *الحل:* Upstash Redis (`src/lib/redis.ts` موجود لكنه **يفشل مفتوحاً** عند غياب Redis).
2. **مسارات ذكاء اصطناعي مكلفة بلا مصادقة**: `gemini/extract-id`, `ai/scan-letter`, `gemini/polish-text`, `documents/generate-ai`.
3. **OTP**: بلا مصادقة + `Math.random()` + المُعرّف يختاره المهاجم (SMS bombing). الحل: `crypto.randomInt` + ربط الحساب + حدّ لكل وجهة.
4. **تعديل البريد الذاتي** في `/api/member/me` مع `autoLinkByEmail` = استيلاء على دور عضو مجلس.
5. **تسريب PII**: `/api/members/directory` (سنة الميلاد/الجنس/المدينة بلا تسجيل دخول)، و`/api/members/services` (واتساب + `userId`)، و`/api/user/[id]` (الدور).
6. **Mollie webhook غير موجود** (`/api/payments/webhook`) → الدفعات لا تُؤكَّد أبداً.
7. **`/api/cron/audit`** يقارن السرّ بـ`!==` لا `timingSafeEqual` (تسريب توقيت).
8. **تقييمات الخدمات**: `rating` بلا حدود (٩٩٩٩) وبلا حدّ لكل مستخدم + كشف أخطاء DB. ✅ **أُصلح (١٣ كانون الأول ٢٠٢٦ — `b03fedd`):** `normalizeRating` (١…٥ صحيح فقط، `src/lib/reviews.ts`)، تقييم واحد لكل مستخدم لكل خدمة (تحديث بدل تكرار)، تحقّق `Member` + `isServiceProvider`، حدّ ٦/١٠د لكل مستخدم، حذف `e.message` من الردود، وسقف ١٠٠ تقييم في `GET`. اختبارات `service-reviews-route.test.ts`.
9. **`/api/donate`** بلا مصادقة + مبلغ من العميل + إشعار لكل مدير بكل طلب (إغراق). ✅ **أُصلح (١٣ كانون الأول ٢٠٢٦ — `b03fedd`):** المبلغ يُحسم بـ`resolveAmount` (١…٥٠٠٠ €)، `paymentMethod` قائمة بيضاء، تحقّق بريد وطول الحقول، إشعار `createMany` باستعلام واحد، رسائل i18n بدل الإنجليزية، **و`IBAN` الحقيقي للمؤسسة بدل `NL13INGB0001234567` الوهمي** عبر `src/lib/organization.ts` (مصدر واحد مع `create-checkout`). اختبارات `donate-route.test.ts` + تحقق حي على الإنتاج مع تنظيف كامل.

---

## ٣) تحليل عميق: عرض الصور والمقالات

### ٣٫١ الصور — ما يحدث فعلياً

```
Post.image (مصدر خارجي)
   └─ resolveImage()  → إن كان خارجياً: /api/media?u=…&t=…&c=…
        └─ /api/media  → fetch → sharp (resize 760×560 webp q66) → كاش سنة immutable
             └─ فشل → 302 إلى /api/placeholder (SVG بلون حسب التصنيف)
```

**المشاكل التي أُصلحت الآن:**
- **تفاوت المقاسات**: مقاس واحد (٧٦٠×٥٦٠) لكل الاستخدامات (بطاقة صغيرة، هيرو، صفحة مقال). أُضيفت أحجام جاهزة `s=thumb|card|hero|detail` ورفع الجودة إلى ٧٢.
- **CLS**: كل `<img>` بلا `width/height`. أُضيفت الأبعاد في صفحة الأخبار وبطاقة المقال و`SafeImage` (يدعم الآن `width/height/fetchPriority/sizes`).
- **`SafeImage` لا يُزامن `src`** عند التنقّل بين مقالات في نفس المسار (تُعرض صورة المقال السابق). أُصلح بـ`useEffect`.
- **صور يوتيوب**: كانت `hqdefault` (٤:٣ مع أشرطة سوداء). الآن `maxresdefault` مع تراجع تلقائي إلى `hqdefault` عند الفشل.
- **عزل لغوي في التصنيفات**: خريطة ألوان/تصنيفات مبنية على نص عربي، فتفقد الصور الإنجليزية/الهولندية تخصيصها. أُضيفت مفاتيح تصنيفات ناقصة (سياسة، صحافة، أخبار عامة، عمل إنساني) وتراجع آمن إلى «أخبار عامة» بدل إظهار نص عربي في `/en` و`/nl`.

**ما زال مطلوباً (خطة ٢):**
1. **الانتقال إلى `next/image`** في البطاقات والهيرو والمقال (`sizes` + AVIF/WebP + lazy تلقائي). ✅ جزئياً: الشعار + الرئيسية (هيرو/مميّز/المزيد/الشريط الجانبي/تكنولوجيا) + بطاقات التصنيف. بقيت الأخبار (سلسلة بدائل يوتيوب) والمعرض.
2. **تخزين الصور فعلياً** بدل الـ hotlink: `src/lib/sync/media.ts` يُنزّل الصورة ثم **يرمي البايتات ويعيد الرابط الخارجي** — تعبٌ بلا فائدة. المطلوب Vercel Blob أو `public/images/news` عبر `scripts/26-localize-images.mjs` في CI.
3. **Backfill منهجي**: نسبة كبيرة من الأخبار بلا صورة حقيقية (الاعتماد على `og:image` فقط). المطلوب أخذ أول صورة داخل المقال (`<img>` في المحتوى) كاحتياط ثانٍ.
4. **مراقبة الصور المكسورة**: تسجيل `onError` في نقطة واحدة وإحصاء أسبوعي بدل الصمت.
5. **حذف الكود الميت** `getEditorialFallback` / `CATEGORY_EDITORIAL_IMAGES` في `image-fallback.ts`.

### ٣٫٢ المقالات — العرض والسلامة

- **تنقية HTML**: أُضيف `src/lib/sanitize-html.ts` (allow-list: فقرات/عناوين/قوائم/روابط/صور/جداول + iframe من YouTube وVimeo فقط، حذف كل `on*` و`style` و`srcdoc`، تحقق من `http/https/mailto/tel`، إغلاق ثغرة `javascript:` بصيغ الترميز). يُطبَّق في **ثلاث نقاط**: العرض (`article-content.tsx`)، الـ API (`/api/news?slug=`)، والكتابة (`db-sync.ts`) — فتُنقّى حتى الصفوف القديمة عند أول عرض.
- **العزل اللغوي للروابط**: فتح `/en/news/<slug عربي>` كان يعرض نصاً عربياً. أُضيف `redirect` إلى لغة المقال الحقيقية.
- **SEO**: `metadataBase` وcanonical كانا مكتوبين `https://sy-nl.org` (موقع خارجي!) — صارا `SITE_URL`. أُضيف `hreflang` عبر `sourceKey`، و`NewsArticle` JSON-LD مع `inLanguage` و`mainEntityOfPage`، و`robots: noindex` لخبر الأعضاء.
- **صفحة القائمة**: كانت `"use client"` بالكامل ⇒ بلا metadata ولا canonical (سيء للفهرسة). فُصلت: `page.tsx` خادمي (metadata + canonical + hreflang) + `news-client.tsx` تفاعلي.
- **خريطة الموقع**: كانت ٤ مسارات عربية فقط. الآن ٨ مسارات × ٣ لغات مع `alternates.languages` + كل المقالات بلغتها.
- **العدّاد**: `views` يُزاد في `after()` مع كل عرض، والقراءة الدقيقة للوقت كانت تحسب طول HTML لا النص. صار وقت القراءة من نص مجرّد، والأرقام تُمرَّر عبر `formatLocalizedDigits` (أرقام عربية في `/`).
- **المزامنة**: خلاصة RSS كانت مقصوصة على **١٠ عناصر** دائماً ⇒ لا ملاحقة للأرشيف. صارت ٦٠ مع احترام `limitPerSource`.

---

## ٤) i18n — الحالة والانحرافات

| الملف | المفاتيح | ملاحظة |
|---|---|---|
| `messages/{ar,en,nl}.json` | ٢٨٩٣ × ٣ | تعادل بنيوي كامل |
| `mobile/i18n/{ar,en,nl}.json` | ٢٠٠٩ × ٣ | ٣٧ namespace ويب غير موجودة في الموبايل |

**المخالفات القائمة (لم تُلمس في هذه الدفعة — تحتاج قراراً/جهداً):**
- **١٠٨ قيمة عربية داخل `messages/nl.json`** (أخطرها `dashboardV2` ٢٨، `dashboard` ١٦، `membership` ٧) — خرق مباشر لقاعدة العزل اللغوي.
- **١٢ قيمة عربية داخل `messages/en.json`** (`whatsappMessages`, `prayers`, `regulations`, `inburgeringQuiz`…).
- **~٦ أرقام لاتينية في `ar.json`** يجب أن تكون مشرقية (`validation.passwordMinLength`, `api.passwordMinLength`, `api.duplicateRequest`, `stats.age45to54`, `memberProfilePage.viewsLast30Days`, `otp.placeholder`).
- **١٨٠ نصاً عربياً مكتوباً مباشرة في شاشات الموبايل**، وأخطرها النمط `locale === "ar" ? "عربي" : "English"` في `mobile/app/(tabs)/index.tsx` و`mobile/app/news/[slug].tsx` ⇒ **المستخدم الهولندي يرى إنجليزية**.
- **الموبايل كان يتجاوز حارس اللغة**: `getNewsDetail` لا يُرسل `locale` ⇒ يُرجع النسخة العربية دائماً. ✅ أُصلح الآن (يُرسل `locale`، والشاشة تُعيد التحميل عند تغييره).

---

## ٥) قاعدة البيانات — ملاحظات جوهرية

- **`build` يشغّل `prisma db push --accept-data-loss` + seed على الإنتاج**: أي تغيير نوع/اسم عمود قد يمسح بيانات Turso. هذه أخطر نقطة تشغيلية في المشروع. المطلوب: `prisma migrate deploy` وترحيلات مُلتزمة في Git.
- **لا توجد Enums**: كل الحالات (`status`, `role`, `category`) نصوص حرّة ⇒ أخطاء إملائية تُخفي الصفوف.
- **فهارس ناقصة** على جداول ساخنة: `Event(published,date)`, `Member(status)`, `Member(nlProvincie,nlCity)`, `Notification(userId,read)`, `Comment(postId,approved)`, `Volunteer(status)`, `Donation(status)`.
- **قيود فريدة ناقصة**: `Member.email`, `BoardMember.userId` (يجب 1:1 مع `User`).
- **`onDelete` غائب** على علاقات الكاتب المطلوبة (`Post.author`, `Course.instructor`, `Job.author`) ⇒ لا يمكن حذف مستخدم له محتوى.
- **بيانات مُسلسلة كنصوص**: `tags`, `committees`, `bioPoints`, `Role.permissions` (JSON في String), `MarketplaceItem.priceAr/priceNl` (سعر كنص `"€ 75"`).
- **أعمدة ترجمة ميتة**: `Post.titleNl/titleEn` غير مستخدمة (الترجمة تتم بصفوف مستقلة لكل لغة)، و`Event` بلا أي حقل ترجمة.

---

## ٦) نظافة المستودع

- الحجم: ~٤٨٣٦ MB (`.next` ٢٢٣٩، `OmniRoute` ١١١٩، `node_modules` ١٢٤٠، `.git` ١١٣).
- **ملفات تشخيص كانت متعقّبة بالخطأ** — أُزيلت من فهرس Git (بقيت على القرص): `scratch/` (٣٢ ملفاً)، `fix-all-dbs.ts`، `fix-live-db.ts`، `fix-images.mjs`، `update_board.cjs`، `members.json`، `t-start.err`، وأُضيفت إلى `.gitignore`.
- `.env` **غير متعقّب** ولا في تاريخ Git ✅ (تحقّق بـ`git log --all -- .env`).
- مطلوب لاحقاً: تقليم تاريخ `.next`/`OmniRoute`، أو نقل الأدوات الخارجية خارج المستودع.

---

## ٧) ما نُفِّذ فعلياً في هذه الدفعة (Plan 1)

**أمان**
1. إزالة الباب الخلفي الإداري (`auth.ts`).
2. مفتاح تشفير حقيقي + توافق خلفي للفك (`crypto.ts`).
3. إغلاق IDOR السيرة الذاتية (`members/[id]/pdf`).
4. مبالغ الدفع من الخادم (`payment-plans.ts` + `create-checkout`) + تحديث الاختبارات.
5. تنقية صفحات الهبوط ولون السمة (`landing/[slug]`).
6. إخفاء محتوى الأعضاء في حِزمة الصفحة (`news/[slug]`).
7. تقوية بروكسي الصور: منع SSRF عبر التحويلات، سقف حجم/بكسل، فحص نوع المحتوى.
8. منع SVG في الرفع + سقف ٥MB.
9. إصلاح IDOR الإشعارات.
10. توحيد رد إعادة تعيين كلمة السر + إبطال الرموز.
11. تقليل تسريب `/api/health` التفصيلي.
12. إلزام فحص TypeScript في البناء + إضافة CSP وHSTS.

**المقالات والصور وSEO**
13. `sanitize-html.ts` جديد + تطبيقه في العرض والـ API والكتابة.
14. تحويل روابط المقال إلى لغتها الصحيحة (`redirect`).
15. canonical/OG/JSON-LD على `SITE_URL` + hreflang.
16. صفحة أخبار بغلاف خادمي (metadata/canonical) وواجهة عميل منفصلة.
17. خريطة موقع متعددة اللغات مع بدائل.
18. أحجام صور متعددة + جودة أعلى + `width/height` + `maxres` ليوتيوب.
19. تصحيح تصنيفات صفحة الأخبار: الفلترة بـ`rawName` والعرض باسم مترجم + مفاتيح ناقصة.
20. أرقام/وقت قراءة مُعرَّبة بشكل مضمون في صفحة المقال.
21. رفع سقف RSS من ١٠ إلى ٦٠.

**الموبايل وi18n**
22. `getNewsDetail(slug, locale)` — إنهاء تجاوز حارس اللغة في الموبايل.
23. مفاتيح جديدة في `messages/*` و`mobile/i18n/*` (إغلاق/سياسة/صحافة/أخبار عامة/SEO).

**النظافة**
24. إزالة ٣٧ ملفاً تشخيصياً من فهرس Git + تحديث `.gitignore`.

**التحقق:** `tsc --noEmit` ✅ ٠ أخطاء · `vitest` ✅ ١٦٤/١٦٤ · `i18n:check` ✅ لا نصوص جديدة (خط الأساس ١٩٩٥ سطراً) · `next build --webpack` ✅.

---

## ٨) الخطة التالية (Plan 2) — بالترتيب

### المرحلة أ — أمان تشغيلي (أسبوع)
1. **Upstash Redis لحدّ الطلبات** ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** أُضيف `createSharedRateLimiter` في `src/lib/rate-limit.ts`: العدّادات في **Upstash Redis** مشتركة بين كل نسخ Serverless (`incr` + `expire`, namespace `ratelimit:<name>:<key>`, نافذة ثابتة `windowMs`). **سلوك مرن:** إن لم يُضبط Redis (`REDIS_URL`/`UPSTASH_REDIS_REST_URL` + `REDIS_TOKEN`/`UPSTASH_REDIS_REST_TOKEN`) تعود الذاكرة المحلية لكل نسخة بلا رفض، والخدمة لا تتوقف؛ وإن كان Redis مضبوطاً وفشل، المسارات الحساسة (`failClosed: true`) **ترفض الطلب** بدل السماح (fail-closed)، والبقية تعود للذاكرة المحلية. `getSharedRedis()` يُصدّر العميل المشترك. **تحويل:** تحوّلت **٢٦ مساراً** من `createRateLimiter` إلى `createSharedRateLimiter` + `tooManyShared` (async)، و`failClosed` مفعَّل على المصادقة (`/api/auth/*`), OTP (`/api/otp/*`), `/api/news`, مسارات AI (`/api/ai/*`, `/api/gemini/*`, `/api/chat/ai`, `/api/chat/ai/stream`, `/api/dashboard/ai*`, `/api/documents/generate-ai`, `/api/notifications/ai-summary`, `/api/members/id-card/verify`, ...). **اختبارات** `shared-rate-limit.test.ts`. **متبقّي:** ضبط متغيّرات Redis في بيئة الإنتاج (Vercel + `.env`) — الكود جاهز ويعمل بذاكرة محلية بلاها.
2. **مصادقة إلزامية لمسارات AI المكلفة + حدّ لكل مستخدم لا لكل IP** ✅ **أُنجز (أمان سابقاً + ١١ كانون الأول ٢٠٢٦):** `gemini/extract-id`, `ai/scan-letter`, `gemini/polish-text`, `documents/generate-ai`, `chat/ai`, `chat/ai/stream`, `dashboard/ai/*`, `notifications/ai-summary`, `ai/*`, `members/id-card/verify` تتطلب جلسة (401)، ومفتاح الحدّ صار `session.user.id`. `ai/news` per-user أو per-IP بحسب الدخول.
3. **OTP آمن** ✅ (بنود ١٠/١٥ الأمنية + هذه الدفعة): `crypto.randomInt`, ربط بالحساب/المعرّف, **إبطال بعد ٣ محاولات** (عدّاد **مخزَّن في `AppSetting`** key `otp-attempts:<identifier>` لا في ذاكرة النسخة؛ يُصفَّر عند إرسال رمز جديد أو نجاح التحقّق؛ `src/lib/otp-attempts.ts`), **حدّ لكل IP + حدّ لكل وجهة** (`otpDestLimiter`, ٣ لكل ١٠ دقائق لنفس المستلم). اختبارات `otp-attempts.test.ts`. (بلا عمود `attempts` جديد على `OtpCode`.)
4. **منع تعديل البريد الذاتي + ربط تلقائي ببريد موثّق** ✅ `PATCH /api/member/me` لا يعدّل `email`. ✅ **اكتمل (١٣ كانون الأول ٢٠٢٦):** `autoLinkByEmail` لم يبقَ مفتوحاً — في `src/lib/auth.ts` صار الربط يمرّ ببوابة `src/lib/email-trust.ts`: `sourceEmailTrust()` تحسب ثقة البريد من تصريح المزوّد (Google/Apple `email_verified`، وFacebook/Azure AD بريدهما موثّق بتصميمه)، و`shouldAutoLink()` ترفض `unknown`/`unverified` — فدخول بـCredentials على بريد عضو مجلس **لا يمنح الدور** (كان استيلاءً محتملاً). إن كان العضو مرتبطاً مسبقاً لا تُعاد عملية الربط إطلاقاً (كان ممكناً إعادة ربطه بحساب آخر بنفس البريد). المحاولة المرفوضة تُسجَّل `warn` بالمعرّف والمزوّد ودرجة الثقة. مخرج طارئ موثّق: `AUTOLINK_ALLOW_UNVERIFIED=1` يعيد السلوك القديم. اختبارات `email-trust.test.ts` (١٦) + `board-autolink-no-steal.test.ts` (٥). **فحص حي على الإنتاج (`6d0edfe`):** أُنشئ حساب Credentials ببريد عضو مجلس دوره `admin` ثم دخل فعلياً عبر `/api/auth/callback/credentials` → `role` في الجلسة `member`، و`boardMember.userId` بقي `null`، و`user.role` في القاعدة لم يُرفع. وحساب الإدارة المرتبط سابقاً («محمد سليم عزيزة») ما زال `admin` بلا تغيير. حُذفت كل بيانات الفحص بعده.
5. **Mollie webhook حقيقي** ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** `/api/payments/webhook` (كان `webhookUrl` يشير لـ404!). التحقّق بإعادة جلب الدفعة من Mollie API (`GET /v2/payments/{id}`) بمفتاح `MOLLIE_API_KEY` (`test_`/`live_`) — **لا يُقرأ أي شيء من جسم الطلب ما عدا `id`**، ولا يُقرأ `id` إلا إن طابق `tr_[A-Za-z0-9]+`. المنطق النقي في `src/lib/payments/mollie.ts` (`parseWebhookPaymentId`, `fetchMolliePayment`, `classifyStatus`, `parseAmount`, `paymentMetadata`, `isMollieKeyConfigured`, `ledgerKey`, `parseLedger`).
   - **`paid`:** للتبرّعات (`metadata.type="donation"`) يُنشأ `Donation` مدفوع بالمبلغ القادم من Mollie (لا من العميل)، `paymentMethod="mollie"`, `paidAt`, `currency`, `email/name` من الحساب إن وُجد (وإلا «Mollie»); للعضوية (`type="membership"`, `planId`) يُسجَّل الدفع في سجل الـidempotency + يُشعَر الإدارة لتفعيل الصلاحية. **ملاحظة صدق:** العضوية حالياً لا تملك حقولاً خاصة في `Member` (لا انتهاء اشتراك ولا باقة)، فلا يُمنح صلاحية تلقائياً؛ التفعيل الفعلي يتطلب قراراً/تغيير مخطط.
   - **إشعار الإدارة بعد التأكيد فقط** (`paid`): `Notification` لكل `admin`, link `/dashboard/v2/finance`, مفاتيح i18n `api.paymentConfirmed*`, `api.paymentType*` في `messages/{ar,en,nl}` (لا نصوص مُضمَّنة).
   - **Idempotency:** `AppSetting` key `mollie:payment:<id>`; المعالجة المكرّرة no-op؛ حجز ذرّي بـ`create` الفريد؛ عند فشل التطبيق يُحرَّر الحجز ويُعاد `5xx` لإعادة المحاولة.
   - **`refunded`/`charged_back`:** إن وُجد `donationId` في السجل يُعلَّم التبرّع `refunded`؛ الحالات الأخرى (`open`,`pending`,`failed`,`canceled`,`expired`) no-op.
   - **بلا مفتاح Mollie:** `503`. **`create-checkout`:** `metadata{userId,type,planId}` موجودة + `isMollieKeyConfigured`. **اختبارات:** `mollie.test.ts` + `mollie-webhook-route.test.ts`. **مؤجَّل بقرار صاحب المشروع (١٣ كانون الأول ٢٠٢٦):** الدفع الإلكتروني **غير مفعَّل** ولم يُضبط `MOLLIE_API_KEY` في `.env` ولا على Vercel. **السبب:** لا مفتاح Mollie على الإنتاج، والدفع الإلكتروني غير مفعّل. لذلك أُزيل `MOLLIE_API_KEY` من `.env.example` ومن جدول متغيّرات `AGENTS.md`.
    - ✅ **إصلاح «النجاح الوهمي» (١٣ كانون الأول ٢٠٢٦ — `7afde2c`):** كان `/pricing` يزوّر الدفع (`setTimeout` ١.٥ ثانية ثم «تم الدفع وتفعيل الاشتراك») بلا أي خصم أو تفعيل. الآن المودال ينادي `POST /api/payments/create-checkout` فعلياً: بلا مفتاح يعرض **بيانات التحويل البنكي + رمز مرجعي من الخادم** (`mode: direct_ideal_transfer`, `paymentReference: SGN-XXXXXX`)، ومع مفتاح Mollie يُحوّل لـ`checkoutUrl`. أُزيل منتقي البنوك غير المؤثر ونصوص المودال صارت مفاتيح `pricingCheckout` في `messages/*` و`mobile/i18n/*` (خط أساس i18n انخفض ١٩٩٥ → ١٩٨٤)، وأُزيل زر «الدفع الإلكتروني» الوهمي من `mobile/app/donate.tsx`، وأُزيل رابط `https://mollie.com/pay/placeholder` من `/api/donate`. **اختبارات:** `payment-plans.test.ts` (٩ اختبارات) + تحقق حي: `/pricing` و`/nl/pricing` و`/en/pricing` = 200، طلب `vip_monthly` → `2.99` + IBAN، ومحاولة تمرير `amount: 0.01` لباقة `gold` أُعيد لها `49.00`.
6. **تقليل PII العام**: إزالة `userId`/`birthYear`/`gender` من الردود العامة، وطلب تسجيل دخول لعرض الواتساب.

### المرحلة ب — الصور والأداء (أسبوعان)
7. ترحيل كل البطاقات إلى `next/image` مع `sizes` وأحجام مطابقة لـ`/api/media`. 🟡 **جارية (١١ كانون الأول ٢٠٢٦):** أُضيف `src/lib/image-allowlist.ts` + `SafeImage` صار يستخدم `next/image` (مع `sizes`/`width`/`height`/`priority`) عندما يكون المصدر قابلاً للتحسين فقط، وإلا يبقى `<img>` عادي. **قيد تقني مكتشف بالاختبار الحقيقي:** محسّن Next يرفض أي مسار محلي يحمل `?query` (يرمي `Image with src ... is using a query string` ويُسقط شجرة React كلها ⇒ صفحة «This page couldn't load»)، وكل صور الأخبار تمرّ عبر `/api/media?u=...` (WebP + كاش Vercel) فتبقى `<img>`؛ وأيضاً `priority` مع `loading="lazy"` كان يرمي استثناءً فسُدّ. المُرحَّل فعلياً: `hero-section`، `featured-list`، `more-news`، `sidebar`، `TechnologyNews`، بطاقات `news/category/[slug]` (هذه صورتُها محلية أو عبر البروكسي فتقبل الأبعاد والـ`sizes` بلا كسر). تُحقّق: صفحة الرئيسية عربية/`nl`/`en` ترجع 200 بلا أخطاء كونسول وبلا حروف عربية في `nl`/`en`، و`/nl/news` و`/en/news` بلا عربية. يتبقّى: `news-client` (له سلسلة بدائل يوتيوب maxres→hq فلا يصلح لـ`fallbackSrc` الواحد) و`gallery` (أبعاد غير معروفة) — يُحسَّنان عند إضافة أبعاد للصور.
8. تخزين الصور محلياً/Blob بدل الـhotlink + تشغيل `26-localize-images` في CI. 🟡 **جارية (١١ كانون الأول ٢٠٢٦):** أُضيف تخزين دائم في **Vercel Blob** داخل `downloadMedia` (`src/lib/sync/media.ts`): تُنزَّل الصورة مرة واحدة وتُرفع باسم مشتق من SHA‑1 (`sync/<hash>.<ext>`) وتُحفظ في `Post.image` رابط Blob بدل رابط المصدر، فلا تنكسر الصور عند انتهاء توكن فيسبوك أو تغيير CDN. **مشروط:** لا يعمل إلا إذا وُجد `BLOB_READ_WRITE_TOKEN` في البيئة (ليس في `.env` المحلي الآن)، وإلا يرجع للسلوك القديم (الرابط الخارجي عبر `/api/media`) بلا أي فشل. **رفضنا** الكتابة في `public/` لأن التطوير يكتب على Turso (نفس قاعدة الإنتاج) فمسار محلي مثل `/uploads/sync/x.jpg` سيكون مكسوراً على Vercel، ورفضنا تشغيل `26-localize-images` في CI لأنه يحشو المستودع بآلاف الملفات. `next.config.mjs` يحتوي أصلاً `**.public.blob.vercel-storage.com` في `remotePatterns` فيُحسَّن تلقائياً. المتبقّي: إضافة `BLOB_READ_WRITE_TOKEN` على Vercel ثم `npm run data:images`/إعادة مزامنة لتعبئة Blob، وتحديث `scripts/26-localize-images.mjs` ليحوّل الصور القديمة إلى Blob بدل `public/`.
9. Backfill للصور من داخل محتوى المقال عندما تفشل `og:image`. ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** السبب الجذري كان مسار RSS — الخلاصات التي بلا `<enclosure>`/`<media:content>` (Euronews/NOS/NU/Tweakers...) تُحفظ بلا صورة للأبد، لأن `extractor` لا يزور الصفحة في هذا المسار. أُضيف `src/lib/sync/image-backfill.ts` (`extractBestImageFromHtml`: og:image ← og:image:url ← twitter:image ← أول `<img>` داخل `<article>` مع دعم `data-src` ورفض الشعارات/الأيقونات/الصور < ٢٠٠px) و`fetchArticleImage` (زيارة واحدة، مهلة ٨ ثوانٍ، فشل صامت)، ويُستدعى من `syncArticleToDb` **فقط عند غياب الصورة** وبميزانية `MAX_BACKFILL_PER_RUN = 6` لكل ١٠ دقائق حتى لا تستهلك المزامنة وقتها. صفحات الشبكات الاجتماعية (فيسبوك/إنستغرام/يوتيوب/X/TikTok) وقوائم RSS مستثناة. اختبار حقيقي على Turso: ٤ من ٦ صفحات أرجعت صورة Euronews حقيقية خلال ~١٠٠–٢٠٠ms، وفيسبوك رجع MISS بسرعة. ١٨ اختبار وحدة جديد (`image-backfill.test.ts`) وكلها ناجحة.
10. تثبيت `SITE_URL` في كل مكان + فحص آلي يمنع أي ذكر لـ`sy-nl.org` في الـmetadata. ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** `sendBoardInviteWhatsApp` صار يستخدم `SITE_URL` بدل نسخة محلية من `NEXT_PUBLIC_APP_URL`، وأُضيف `checkSiteUrl()` في `scripts/08-validate-i18n.ts` يرفض (١) ذكر `sy-nl.org` في ملفات metadata/روابط الموقع (`src/lib/site.ts`, `app/layout.tsx`, `[locale]/layout.tsx`, `robots.ts`, `sitemap.ts`, `manifest.ts`, `lib/email.ts`, `lib/sync/social-share.ts`) و(٢) أي `metadataBase: new URL("http...")` مكتوب يدوياً بدل `new URL(SITE_URL)`.

### المرحلة ج — البيانات (أسبوع)
11. استبدال `db push --accept-data-loss` بترحيلات (`prisma migrate`). ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** بما أن `prisma migrate` لا يدعم عناوين `libsql://` (Turso) بلا سيرفر وكيل، أُضيف مُشغّل ترحيلات خاص: `scripts/31-migrate.mjs` + مجلد `prisma/sql-migrations/` (`0001_baseline`, `0002_hot_table_indexes`) وجدول تتبّع `_sgn_migrations`. `npm run build` صار `prisma db push` (بلا `--accept-data-loss`) ثم `31-migrate.mjs` ثم seed ثم build، والمُشغّل يختار Turso تلقائياً في الإنتاج (أو `--target=turso|local`). طُبِّق على Turso والمحلي وتم التأكد أن إعادة التشغيل لا تفعل شيئاً. **قاعدة جديدة:** أي تعديل على `prisma/schema.prisma` يحتاج ملف SQL مرافق وإلا لن يصل للإنتاج. **ترحيل `0003` — `Post.authorId` (نُفِّذ ١٣ كانون الأول ٢٠٢٦):** كان على Turso `TEXT NOT NULL` مع `ON DELETE RESTRICT` بدل `SET NULL`، فحذف أي حساب له مقالات يفشل، وأي مقال بلا مؤلف لا يُدخَل. أُعيد بناء الجدول في `prisma/sql-migrations/0003_post_author_nullable.sql` **مع حارس أمان**: جدولا `Comment`/`Favorite` مربوطان بـ`ON DELETE CASCADE`، فأي صف فيهما كان سيمسح مع `DROP TABLE`. الحارس (`CHECK (x = 0)`) يُفشل الترحيل كاملاً لو كانا غير فارغين. النسخ الاحتياطي: ٣٠٥٩ صفاً في ملف JSON قبل التنفيذ. **النتيجة المتحقَّقة:** `authorId NOT NULL = 0`، `onDelete = SET NULL`، ٣٠٥٩ صفاً كما هي، ٧ فهارس كما هي، إدخال مقال بلا مؤلف يعمل، و`Comment`/`Favorite` = ٠.
12. إضافة الفهارس والقيود الفريدة و`onDelete` المذكورة أعلاه. ✅ **أُنجز جزئياً (١١ كانون الأول ٢٠٢٦):** أُضيفت فهارس `Event(published,date)`, `Member(status)`, `Member(nlProvincie,nlCity)`, `Notification(userId,read)`, `Comment(postId,approved)`, `Volunteer(status)`, `Donation(status)` و`Donation(createdAt)`، وقيود فريدة `Member.email` و`BoardMember.userId` (تم التحقق من عدم وجود تكرارات على Turso والمحلي قبل الإضافة). صارت علاقات الكاتب `Post.author`/`LiveStream.author`/`Course.instructor`/`Job.author` اختيارية مع `onDelete: SetNull` (يبقى المحتوى بعد حذف الحساب)، وعولجت المواضع التي كانت تقرأ `author.name` بلا `?.` في صفحتي `live-streams` و`courses`. طُبّقت الفهارس والقيود الفريدة نفسها على Turso بـ`CREATE INDEX IF NOT EXISTS` بعد التحقق من عدم وجود تكرارات (`Member.email` تكرارات = ٠، `board_members.userId` = ٠)، و`prisma migrate diff` يُظهر أن تحويل `authorId` إلى `NULL` يتطلب إعادة بناء ٤ جداول — لذا يُؤجَّل تنفيذه على Turso حتى بند ١١ (`prisma migrate`).
13. تنظيف أعمدة الترجمة الميتة أو تفعيلها بشكل موحّد (`Event.titleNl/En`, `Post.contentNl/En`). ✅ **أُنجز (١١ كانون الأول ٢٠٢٦) بقرار من صاحب المشروع — «عنوان بديل»:** استُخدمت `Post.titleNl/titleEn` كعنوان بديل بدل حذفها. `/api/news` صار يقبل `fallbackTitles=true` (يرسله الويب تلقائياً في `/nl` و`/en` وصفحات التصنيف)، فيضمّ الأخبار العربية التي لا صف ترجمة لها لكن لها عنوان هولندي/إنجليزي قديم، ويعرض **العنوان المترجم فقط** مع حذف المقتطف والملخص والوسوم العربية (عزل لغوي)، والرابط يمرّ بتحويل الصفحة إلى النسخة العربية. النتيجة المقيسة محلياً على Turso: قائمة `/nl` ٩٦٦ → ١٠٩١ خبراً و`/en` → ١٠٧٠، بلا أي عنوان أو مقتطف عربي في الاستجابة، وقائمة `ar` بلا تغيير (٨٤٦). الموبايل لا يمرّر العلم، فلا يُعرض خبر عربي في قوائمه. `Event` لا يملك أي حقل ترجمة أصلاً.

### المرحلة د — i18n والموبايل (أسبوعان)
14. تصفير القيم العربية في `messages/nl.json` (١٠٨) و`en.json` (١٢) + إضافة قاعدة CI تمنع أي حرف عربي في `/en` و`/nl`. ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** لا حروف عربية في `messages/{en,nl}.json` ولا `mobile/i18n/{en,nl}.json`، وأُضيف فحص `checkLocaleIsolation()` في `scripts/08-validate-i18n.ts` يفشل (`exit 1`) عند وجود أي حرف عربي في ملفات en/nl (ويُجرَّب تلقائياً في `npm run i18n:check` وCI).
15. تعريب الأرقام في `ar.json` (٦ قيم) وإضافة فحص تلقائي يمنع `[0-9]` في قيم `ar` غير التقنية. ✅ **أُنجز (١١ كانون الأول ٢٠٢٦):** عُرِّبت ١٦ قيمة في `messages/ar.json` و٦ في `mobile/i18n/ar.json` (الأعمار، حدود كلمة المرور، OTP، الأسعار، نسبة الخصم، آخر ٣٠ يوم...)، وأُضيف فحص أرقام لاتينية في قيم `ar` مع استثناء المفاتيح/القيم التقنية (هاتف، IBAN، لون HEX، نسخة، `B2B`).
16. استبدال النصوص المباشرة في الموبايل بمفاتيح. ✅ أُنجز: روابط الرئيسية السريعة (صلاة/ماسح/اندماج/خريطة/سوق) صارت مفاتيح `home.quick*`، ونص معرض الصور صار `gallery.noImages` (كان المستخدم الهولندي يرى إنجليزية). ✅ **اكتملت الدفعة (١١ كانون الأول ٢٠٢٦):** أُزيلت كل النصوص العربية المباشرة من شاشات الموبايل (`emergency`, `community-map`, `prayers`, `inburgering`, `brief-scanner`, `ai-ops`, `member-profile`, `dashboard`, `services`, `marktplaats`, `(tabs)/index|messages|profile`, `settings`, `_layout`) واستُبدلت بمفاتيح `t()` جديدة في `mobile/i18n/{ar,en,nl}.json` (emergency, communityMap, inburgeringQuiz, briefScanner, dashboardAIOps, memberProfilePage, dashboard, directory, marktplaats, chat). المتبقّي الوحيد نصوص وظيفية (قيم تصنيفات API، أسماء مدن، مصفوفة الأرقام العربية) وتعليقات كود.

### المرحلة هـ — ميزات مستقبلية (خارطة طريق)
- **PWA + إشعارات فورية** للويب (Web Push) بنفس بنية إشعارات الموبايل.
- **بحث دلالي فعّال**: `JINA_API_KEY`/`QDRANT_URL` مفقودان في الإنتاج ⇒ البحث اليوم كلمات مفتاحية فقط. تفعيلهما يحوّل البحث إلى «اسأل عن أي خبر».
- **لوحة تحليلات محتوى**: أي تصنيف/مصدر يجلب قراءات، وأي صور تفشل، ومعدّل الترجمة الناجحة لكل لغة.
- **أرشفة تلقائية للأخبار القديمة** + صفحات «الأكثر قراءة» مبنية على عدّاد مشاهدات مجمّع (بدل كتابة DB مع كل عرض).
- **تحسين Core Web Vitals**: قياس LCP/CLS/INP في CI (Lighthouse) مع عتبة تفشل البناء.
- **تدوير الأسرار**: `ENCRYPTION_SECRET` صريح في `.env`/Vercel بدل الاعتماد على `NEXTAUTH_SECRET`، وتدوير دوري موثّق.


---

## 📦 ملحق — نقل المستودع وإصلاحات ما بعد النشر (١٠ كانون الأول ٢٠٢٦)

### ١) المستودع الجديد
- المستودع الأساسي صار **`https://github.com/Salim-Grav/S-R-CoreSync-S.G.N`** (عام) لأن `S-R-CoreSync/SR-SGN` ما عاد متاحاً للحساب.
- الرفع الأول فشل بسبب **secret scanning**: تاريخ المستودع القديم يحتوي `.env` في كوميتات قديمة. الحل: تاريخ نظيف (أورفان) بكوميت واحد يضم **١٧٨٧ ملف**.
- التاريخ القديم كامل محفوظ محلياً: فرع `legacy-history` + ريموت `legacy-origin`.
- `CRON_SECRET` مضبوط على المستودع الجديد عبر API (GitHub Actions → Settings → Secrets).
- تم ربط مشروع Vercel بـ`Salim-Grav/SGN` (Production Branch: `main`) — النشر التلقائي يعمل الآن، و`vercel[bot]` ينشئ Deployment لكل push.
- **تحديث:** المستودع الأساسي نُقل إلى `Salim-Grav/S-R-CoreSync-S.G.N` (مطابق تماماً: نفس الـcommit ونفس الـtree)، و`Salim-Grav/SGN` بقي نسخة احتياطية.

### ٢) أخطاء ظهرت بعد النشر وأُصلحت

| المشكلة | الأثر | الإصلاح |
|---|---|---|
| `NEXT_PUBLIC_APP_URL=http://localhost:3000` في بيئة الإنتاج | كل `canonical` و`hreflang` و`og:url` و`sitemap` كانت تشير إلى localhost | `src/lib/site.ts` صار ياخد `VERCEL_PROJECT_PRODUCTION_URL` أولاً، ويرفض أي قيمة محلية، ثم يرجع للرابط الرسمي |
| `metadataBase` مثبّت على `https://sy-nl.org` في `app/layout.tsx` و`[locale]/layout.tsx` و`join/page.tsx` | ودجت الموقع الرسمي تُنسب لمشروع خارجي | استُبدل بـ`SITE_URL` + `alternates.languages` للثلاث لغات |
| مقال عربي يُفتح عبر `/en/news/<slug>` | نص عربي كامل داخل قوقعة إنجليزية (خرق قاعدة العزل اللغوي) | في `src/proxy.ts`: كشف slug عربي على مسار `/en` أو `/nl` وإرجاع **308** إلى `/news/<slug>` قبل أي بث |
| `redirect()` داخل الصفحة كان ينتج **Soft Redirect** (`meta refresh` بعد ثانية + HTTP 200) | فهرسة مكررة للنسخة الخطأ، وتجربة مستخدم سيئة | السبب `[locale]/loading.tsx` (Suspense) — ولذلك نُقل الفحص الحاسم إلى الـproxy |
| `generateMetadata` في صفحة المقال يبني canonical بلغة المسار لا بلغة المقال | canonical خاطئ عند فتح مقال بلغة أخرى | صار canonical و`hreflang` يُبنيان على `post.locale`، مع `robots: noindex` عند عدم التطابق |
| مفاتيح `dashboardV2.permissions` مسطّحة بنقاط (`news.create`) | next-intl يرمي `INVALID_KEY` ويكسر كل صفحة في وضع التطوير | حُوّلت إلى بنية متداخلة `permissions.news.create` في `messages/*.json` و`mobile/i18n/*.json` |

### ٣) نتيجة التحقق الحي (بعد النشر)
- `/`, `/en`, `/nl` → 200 مع `canonical` ذاتي و`hreflang` للثلاث لغات + `x-default`.
- `/en` و`/nl`: صفر حرف عربي في HTML.
- `/en/news/<ar-slug>` و`/nl/news/<ar-slug>` → **308** إلى `/news/<slug>`؛ `/en/news` (القائمة) يبقى 200.
- `/api/health` → `ok`، `/api/news` و`/api/news/categories` تعمل بالثلاث لغات.
- بروكسي الصور `/api/media` يرجّع `image/webp` مع `immutable` كاش.
- خريطة الموقع تحتوي مسارات اللغات الثلاث + `xhtml:link` للمقالات المترجمة.

---

## 📌 تحديثات خطة التنفيذ الثانية — الأمان أولاً (١٠ كانون الأول ٢٠٢٦)

- **OTP:** توليد الرمز الآن بـ`crypto.randomInt` (بدل `Math.random`)، وإبطال الرمز بعد ٣ محاولات خاطئة (العدّاد في الذاكرة؛ الحل الدائم يستخدم عمود `attempts` على جدول `OtpCode`).
- **سرّ cron:** مقارنة بتغيير التوقيت (`safeEqualStrings` جديد في `src/lib/secure-secret.ts`) في `/api/cron/audit` و`/api/health` (كانت `/api/sync` و`/api/ai/vision-check` أصبحتا تستخدمان `timingSafeEqual` مسبقاً).
- **مسارات AI مكلفة:** `/api/gemini/extract-id`، `/api/ai/scan-letter`، `/api/gemini/polish-text`، `/api/documents/generate-ai` الآن تتطلب جلسة (401 بخلافها).
- **تقليل PII:** `/api/members/directory` أصبحت لا تعيد `birthYear` و`gender`؛ `/api/members/services` أزالت `userId` و`whatsapp` إلا للمسجّلين.
- **منع تعديل بريد العضو بنفسه:** `PATCH /api/member/me` لا يعدّل `email`، و`POST /api/member` يُفرض البريد من حساب الدخول عند وجود جلسة.

## 📌 تحديثات خطة التنفيذ الثانية — الصور والأداء (١١ كانون الأول ٢٠٢٦)

- **`next/image` مع `sizes` (بند ٧):** أُضيف `src/lib/image-allowlist.ts`، وصار `SafeImage` يمرّر الصور إلى `next/image` **فقط** إن كان المصدر قابلاً للتحسين. اكتُشف بالتجربة أن محسّن Next يرمي استثناءً (يُسقط الصفحة كلها) عند تمرير مسار محلي فيه `?query` — وكل صور الأخبار تمرّ عبر `/api/media?u=...`، فبقيت `<img>` (وهي أصلاً WebP من كاش Vercel). رُحّلت الرئيسية (هيرو/مميّز/المزيد/الشريط الجانبي/تكنولوجيا) وبطاقات التصنيف. أُصلح أيضاً تعارض `priority` مع `loading="lazy"` الذي كان يرمي استثناءً مماثلاً.
- **Backfill صور الأخبار (بند ٩):** `src/lib/sync/image-backfill.ts` يزور صفحة المصدر مرة واحدة عند غياب الصورة (og:image ← twitter:image ← أول صورة داخل `<article>`)، بميزانية ٦ زيارات لكل تشغيل ومهلة ٨ ثوانٍ، مع استثناء الشبكات الاجتماعية والخلاصات.
- **تخزين الصور في Blob (بند ٨):** `downloadMedia` يرفع الصورة إلى Vercel Blob عند وجود `BLOB_READ_WRITE_TOKEN` ويعيد رابط Blob الدائم؛ وإلا يعود للرابط الخارجي بلا فشل. لا كتابة في `public/` إطلاقاً.
- **التحقق:** ١٨٠ اختبار وحدة ناجح (`image-allowlist` ٦ + `image-backfill` ١٨)، `tsc --noEmit` نظيف، `npm run i18n:check` ١٩٩٥/١٩٩٥، `npm run build` ناجح، والنشرات `af87bb3` و`eb4d055` ظهرت على `https://sgn-drab.vercel.app` — `/` و`/nl` و`/en` ترجع 200 بلا أخطاء كونسول وبلا أي حرف عربي في `nl`/`en`.
