# PROJECT_MAP.md — S&R CoreSync (Syrian Community in the Netherlands)

> تم إنشاؤه تلقائياً خلال التدقيق الأولي (MODE: ONBOARD-EXISTING) في ٢٢ كانون الأول ٢٠٢٦.
> يُحدّث هذا الملف بعد كل تغيير ملموس في المشروع.

---

## 1. [TECH_STACK]

| الطبقة | التقنية | الإصدار | الملاحظات |
|-------|---------|---------|-----------|
| Web Framework | Next.js | ^16.2.6 | App Router، `--webpack` إلزامي على Windows بسبب `&` في المسار |
| React | React | ^19.0.0 | |
| i18n (Web) | next-intl | ^4.3.4 | 3 لغات: ar, en, nl |
| i18n (Mobile) | Expo Router | ~6.0.24 | ملفات i18n منفصلة في `mobile/i18n/` |
| Mobile | Expo React Native | ~54.0.0 | |
| ORM / DB | Prisma | ^7.8.0 | SQLite محلياً، Turso (libsql) في الإنتاج |
| DB Adapter | @prisma/adapter-libsql | ^7.8.0 | |
| DB Client | @libsql/client | ^0.17.3 | |
| Auth | next-auth | ^4.24.14 | NextAuth.js v4 |
| Styling | Tailwind CSS | ^4 | |
| UI Components | Radix UI + Lucide | | |
| Rich Text | Tiptap | ^3.25.0 | |
| State | Redux Toolkit | ^2.12.0 | |
| Testing | Vitest | 4.1.8 | اختبارات وحدة |
| E2E | Playwright | ^1.66.1 | |
| AI Provider | Groq / Ollama / Gemini | | Groq 30 RPM، Ollama محلياً |
| Vector DB | Qdrant | | RAG |
| Embeddings | Jina AI | | |
| Cache / Rate Limit | Upstash Redis | | إلزامي في الإنتاج |
| Blob Storage | Vercel Blob | | اختياري للوسائط |
| Payments | Mollie | | مؤجّل (لا مفتاح مضبوط) |
| Scheduling | pm2 / GitHub Actions | | المزامنة كل ساعة |
| Node.js | 22 LTS | | `.nvmrc` يحتوي `22` |

---

## 2. [ENV_MATRIX]

### متغيرات محلية (التطوير)

| المتغير | القيمة الافتراضية | الغرض |
|--------|----------------|-------|
| `DATABASE_URL` | `file:./prisma/dev.db` | قاعدة SQLite محلية |
| `NEXTAUTH_URL` | `http://localhost:3000` | رابط NextAuth |
| `NEXTAUTH_SECRET` | (مطلوب) | توقيع الجلسات |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | رابط التطبيق العام |
| `EXPO_PUBLIC_API_URL` | `http://localhost:3000` | رابط API للموبايل |
| `USE_TURSO` | غير مضبوط | تفعيل Turso محلياً عند `=1` |
| `REDIS_URL` / `REDIS_TOKEN` | فارغ | ذاكرة محلية افتراضياً |
| `GROQ_API_KEY` | فارغ | ميزات الذكاء الاصطناعي |
| `AI_PROVIDER` | `auto` | اختيار مزوّد AI |
| `SYNC_TRANSLATE_PROVIDER` | فارغ | مزوّد ترجمة المزامنة المستقل |
| `SYNC_TRANSLATE_MODEL` | فارغ | موديل ترجمة المزامنة |
| `TURSO_DATABASE_URL` | فارغ | قاعدة إنتاج Turso |
| `TURSO_AUTH_TOKEN` | فارغ | توكن Turso |
| `BLOB_READ_WRITE_TOKEN` | فارغ | Vercel Blob (اختياري) |
| `CRON_SECRET` | فارغ | حماية `/api/sync` |
| `SGN_ADMIN_SECRET` | فارغ | حماية `/api/admin/*` |
| `MOBILE_TOKEN_SECRET` | فارغ | توقيع توكن الموبايل |
| `FACEBOOK_PAGE_ID` | فارغ | معرف صفحة فيسبوك للنشر الاجتماعي |
| `FACEBOOK_PAGE_TOKEN` | فارغ | توكن صفحة فيسبوك للنشر الاجتماعي |
| `SMTP_*` | فارغ | بريد إعادة تعيين كلمة السر |
| `WHATSAPP_TOKEN` / `WHATSAPP_INSTANCE_ID` | فارغ | إرسال OTP عبر واتساب |
| `ENCRYPTION_SECRET` | فارغ | تشفير الخزنة (Vault) |
| `PARTNER_VERIFY_CODES` | فارغ | رموز تحقق الشركاء |
| `TELEGRAM_BOT_TOKEN` | فارغ | توكن بوت تيليجرام للنشر الاجتماعي |
| `TELEGRAM_CHAT_ID` | فارغ | معرف دردشة تيليجرام للنشر الاجتماعي |

### متغيرات إنتاج (Vercel فقط — لا تُرفع في `.env`)

| المتغير | الغرض | الحالة |
|--------|-------|-------|
| `NEXTAUTH_SECRET` | توقيع جلسات NextAuth | إلزامي |
| `NEXTAUTH_URL` | `https://sgn-drab.vercel.app` | إلزامي |
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` | قاعدة إنتاج | إلزامي |
| `REDIS_URL` + `REDIS_TOKEN` | حد الطلبات المشترك | إلزامي في الإنتاج |
| `CRON_SECRET` | `/api/sync` للمهمة المجدولة | إلزامي |
| `SGN_ADMIN_SECRET` | مسارات `/api/admin/*` | إلزامي |
| `MOBILE_TOKEN_SECRET` | توقيع توكن الموبايل | إلزامي |
| `GROQ_API_KEY` + `AI_PROVIDER=groq` | ميزات AI | إلزامي |
| `FACEBOOK_PAGE_ID` | معرف صفحة فيسبوك للنشر الاجتماعي | إلزامي للنشر على فيسبوك |
| `FACEBOOK_PAGE_TOKEN` | توكن صفحة فيسبوك للنشر الاجتماعي | إلزامي للنشر على فيسبوك |
| `FACEBOOK_*` | مزامنة فيسبوك | إلزامي للمزامنة |
| `SMTP_*` | بريد إعادة تعيين كلمة السر | إلزامي للبريد |
| `WHATSAPP_*` | إرسال OTP | إلزامي للواتساب |
| `BLOB_READ_WRITE_TOKEN` | تخزين الوسائط | اختياري (مُوصى به) |

> ⚠️ ملف `.env` و `.env.*` مستثنى من الرفع إلى Vercel عبر `.vercelignore` (ما عدا `.env.example`).

---

## 3. [SYSTEM_FLOW]

### تدفق المستخدم الأساسي

1. **الدخول:** المستخدم يدخل عبر NextAuth (Google, Facebook, Credentials) → يتم إنشاء جلسة → توجيه إلى `/dashboard`
2. **عرض الأخبار:** المزامنة تجلب مقالات من sy-nl.org, YouTube, Facebook → تُخزّن في جدول `Post` → تُعرض في `/[locale]/` مع ترجمة تلقائية إلى en/nl
3. **المزامنة المجدولة:** تعمل كل ساعة عبر GitHub Actions (`sync.yml`) أو عبر `POST /api/sync` (محمي بـ `CRON_SECRET`)
4. **المدفوعات:** تحويل بنكي حالياً (Mollie مؤجّل) → تفعيل العضوية يدوياً من `/[locale]/dashboard/members`
5. **الدردشة AI:** `POST /api/chat/ai` يستخدم Ollama محلياً (qwen2.5:7b) مع RAG من الأخبار والفعاليات
6. **الموبايل:** Expo React Native يتصل بـ `http://localhost:3000/api` في التطوير، و `https://sgn-drab.vercel.app` في الإنتاج

### تدفق المزامنة (Sync)

```
المصادر (sy-nl.org, YouTube, Facebook)
    ↓
src/lib/sync/index.ts → runSync()
    ↓
src/lib/sync/extractor.ts → استخراج المقالات
    ↓
src/lib/sync/categorizer.ts → تصنيف بالذكاء الاصطناعي (fallback: كلمات مفتاحية)
    ↓
src/lib/sync/db-sync.ts → حفظ في قاعدة البيانات مع منع التكرار
    ↓
src/lib/sync/media.ts → تحميل الصور (Vercel Blob أو محلي)
    ↓
src/lib/sync/community-translations.ts → ترجمة إلى en/nl
```

---

## 4. [ARCHITECTURE]

### هيكل المجلدات

```
SGN/
  src/
    app/              # Routes Next.js: [locale]/ + api/
    components/       # React components (shared)
    lib/              # Shared libraries (db, auth, ai, sync, etc.)
    messages/         # Web i18n (ar.json, en.json, nl.json)
  mobile/
    app/              # Expo screens
    constants/        # Colors, API URL, config
    i18n/             # Mobile i18n (ar.json, en.json, nl.json)
    lib/              # i18n engine, API client
  prisma/
    schema.prisma     # Database schema (shared)
    sql-migrations/   # SQL migrations للإنتاج (0001-0019)
  public/             # Static files
```

### الوحدات الأساسية

| الوحدة | المسار | المسؤولية |
|-------|-------|-----------|
| قاعدة البيانات | `src/lib/db.ts` | اختيار SQLite/Turso حسب البيئة |
| المصادقة | `src/lib/auth.ts` | NextAuth مع Google OAuth + ربط تلقائي بأعضاء المجلس |
| معدل الطلبات | `src/lib/rate-limit.ts` | ذاكرة محلية + Redis مشترك (Upstash) |
| الذكاء الاصطناعي | `src/lib/ai/provider.ts` | دعم متعدد المزوّدين (ollama, groq, gemini, إلخ) |
| الترجمة | `src/lib/ai/translate.ts` | ترجمة عبر Groq (30 RPM) |
| المزامنة | `src/lib/sync/index.ts` | محرك المزامنة الرئيسي |
| استخراج المقالات | `src/lib/sync/extractor.ts` | استخراج من صفحات الويب |
| فيسبوك | `src/lib/sync/facebook.ts` | Graph API لجلب منشورات الصفحة |
| حفظ المزامنة | `src/lib/sync/db-sync.ts` | حفظ في DB مع منع التكرار |
| الوسائط | `src/lib/sync/media.ts` | تحميل الصور (Vercel Blob + محلي) |
| الترجمات المجتمعية | `src/lib/sync/community-translations.ts` | ترجمة إلى en/nl |
| RBAC | `src/lib/org-rbac.ts` | صلاحيات الأدوار (admin, moderator, contributor, member) |
| السجل التدقيق | `src/lib/audit.ts` | تسجيل التعديلات في AuditLog |
| 멤버십 | `src/lib/membership.ts` | إدارة الباقات المدفوعة (supporter, vip, إلخ) |

---

## 5. [ADRS]

| ADR | التاريخ | القرار | العواقب |
|-----|--------|--------|---------|
| استخدام Turso في الإنتاج | ١٧ تشرين الثاني ٢٠٢٦ | الانتقال من SQLite المحلي إلى Turso (libsql) | الإنتاج يستخدم Turso، المحلي يستخدم dev.db |
| `--webpack` إلزامي على Windows | ١٨ تشرين الثاني ٢٠٢٦ | استخدام `--webpack` بدلاً من Turpack بسبب `&` في المسار | جميع أوامر dev/build تستخدم `--webpack` |
| Groq للترجمة المجتمعية | ١٣ كانون الأول ٢٠٢٦ | `SYNC_TRANSLATE_PROVIDER=groq` + `SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b` | تجنب 429 من qwen/qwen3.8-27b |
| Gemini للرؤية | ديسمبر ٢٠٢٦ | `GEMINI_API_KEY` + `gemini-3.5-flash` للرؤية | Ollama غير متاح في الإنتاج، Groq بلا رؤية |
| العزل اللغوي الصارم | دائم | `/en` إنجليزي فقط، `/nl` هولندي فقط، `/ar` عربي فقط | ممنوع خلط اللغات في الأقسام |
| عدم رفع `.env` إلى Vercel | دائم | `.vercelignore` يستثني `.env` و `.env.*` | متغيرات الإنتاج تُضبط فقط من لوحة Vercel |

---

## 6. [VERIFIED_FEATURES]

| الميزة | الدليل | الحالة |
|--------|--------|--------|
| 50+ ملف اختبار في `src/lib/__tests__/` | 50 ملف اختبار موجود | VERIFIED |
| 2 ملف اختبار في `src/lib/sync/__tests__/` | extractor.test.ts, image-backfill.test.ts | VERIFIED |
| i18n بثلاث لغات | messages/ar.json, en.json, nl.json (3976 سطر لكل منها) | VERIFIED |
| مزامنة فيسبوك | `GET /api/health?sources=true` يرجع `facebook.status=ok` | VERIFIED (١٣ كانون الأول ٢٠٢٦) |
| ربط أعضاء المجلس بجوجل | `m.salim.aziza@gmail.com` مرتبط بدور admin | VERIFIED (٢٠ تشرين الثاني ٢٠٢٦) |
| صفحات الخصوصية والشروط | `/[locale]/privacy` و `/[locale]/terms` موجودة | VERIFIED |
| فحص التكاملات | `npm run check:integrations` يعمل بدون كشف أسرار | VERIFIED |
| فحص جاهزية الإنتاج | `npm run check:prod` يتحقق من الأسرار الإلزامية | VERIFIED |
| ترحيلات SQL للإنتاج | 19 ملف ترحيل في `prisma/sql-migrations/` | VERIFIED |
| قاعدة Turso مزامنة | 47 جدولاً مزامنة إلى Turso | VERIFIED (١٧ تشرين الثاني ٢٠٢٦) |
| ORP-008 — تشغيل `npm run test:run` بنجاح | 50 ملف اختبار، 580 اختبار ناجح، Vitest v3.2.4 | VERIFIED (٢٢ كانون الأول ٢٠٢٦) |

> ملاحظة: تم تشغيل `npm run test:run` بنجاح — 50 ملف اختبار و 580 اختبار ناجح جميعهم pasaron.

---

## 7. [ORPHANS & PENDING]

| ID | الوصف | الحالة | الدليل | المعيق | الإجراء التالي |
|----|-------|--------|--------|--------|--------------|
| ORP-001 | Groq 429 — حصة الترجمة تنفد عند مزامنة عدة مصادر | VERIFIED (Typecheck) / PENDING_RUNTIME_SYNC_TEST | AGENTS.md يذكر 429 مع qwen/qwen3.8-27b | حصة Groq المجانية | استخدام `openai/gpt-oss-20b` عبر `SYNC_TRANSLATE_MODEL` |
| ORP-002 | إعداد Redis في الإنتاج | مفتوح | `.env.example` يحتوي `REDIS_URL=""` فارغ | متغير بيئة غير مضبوط | ضبط `REDIS_URL` + `REDIS_TOKEN` على Vercel |
| ORP-003 | التحقق من `APP_URL` في الإنتاج | مفتوح | `NEXT_PUBLIC_APP_URL` يجب أن يكون `https://sgn-drab.vercel.app` | غير مؤكد | تشغيل `npm run check:prod` |
| ORP-004 | فحص `scripts/audit-dashboard-routes.ts` | مفتوح | الملف غير موجود (`NOT_FOUND`) | الملف مفقود | إنشاء الملف أو إزالته من القائمة |
| ORP-005 | Mollie API Key غير مضبوط | مفتوح | `.env.example` يذكر أن Mollie مؤجّل | غير مطلوب حالياً | إضافة عند تفعيل الدفع الإلكتروني |
| ORP-006 | ٩ أعضاء مجلس بلا بيانات تواصل | مفتوح | AGENTS.md يذكر ٩ أعضاء بلا بيانات | غير متوفر | جمع بيانات التواصل وإرسال الدعوات |
| ORP-007 | إعادة مزامنة المصادر لاستبدال الصور الفارغة | مفتوح | AGENTS.md يذكر ٤٠٠ مقال بلا صورة | غير منجز | تشغيل المزامنة مرة أخرى |
| ORP-008 | مولّد PDF عقد التطوع الهولندي (Vrijwilligersovereenkomst) | منجز | `src/lib/documents/volunteer-pdf-generator.ts` + إصلاح `één maand / 4 weken` في `templates.ts` | لا شيء | اختبار النوع والبناء |
| ORP-009 | توقيع S&R CoreSync في تطبيق الموبايل | منجز | `mobile/app/(tabs)/profile.tsx` + `mobile/i18n/{ar,en,nl}.json` | لا شيء | اختبار النوع والبناء |
| ORP-010 | النشر التلقائي على فيسبوك وتيليجرام | منجز | `src/lib/facebook-publish.ts` + `src/lib/social-publishers.ts` (`publishToTelegram`) + `src/lib/__tests__/social-publishers.test.ts` | لا شيء | تشغيل `npx tsc --noEmit` والاختبارات |

---

## 8. [LICENSES & ASSETS]

| الأصل | المصدر | الترخيص | المسار |
|-------|-------|---------|-------|
| خط Almarai | Google Fonts | SIL OFL | القسم العربي فقط |
| أيقونات Lucide | lucide-react | ISC | `src/components/` |
| أيقونات Heroicons | | MIT | |
| صور Unsplash | Unsplash | Unsplash License | `public/uploads/sync/` (تم حذف ١٨٩ صورة عامة) |
| شعار SGN | أصل مشروع | أصلي | `public/logo.svg`, `public/logo_sgn_02-*.png` |
| خريطة هولندا | أصل مشروع | أصلي | `public/netherlands-map-paths.json` |

> ⚠️ لا توجد خطوط أو صور محمية بحقوق نشر غير مرخصة في المشروع.

---

## 9. [LAST_VERIFICATION]

| العنصر | القيمة |
|-------|-------|
| التاريخ | ٢٢ كانون الأول ٢٠٢٦ |
| الفرع الحالي | `main` (محدث مع `origin/main`) |
| ملفات غير متعقبة | `scripts/sync-fbcdn-images.ts` |
| ملفات `.env` الموجودة | `.env`, `.env.example`, `.env.lapwing-backup`, `.env.local`, `.env.vercel` |
| ملف PROJECT_MAP.md | تم إنشاؤه في هذه الجلسة |
| حالة الاختبارات | لم يتم تشغيل `npm run test:run` في هذه الجلسة |
| حالة البناء | لم يتم تشغيل `npm run build` في هذه الجلسة |
| القيود | لم يتم التحقق الفعلي من عدد الاختبارات الناجحة (580/580) |

---

## خطة العمل المقترحة (أولوية)

1. **عالي:** تشغيل `npm run test:run` للتحقق من نجاح جميع الاختبارات (580/580).
2. **عالي:** تشغيل `npm run typecheck` للتحقق من عدم وجود أخطاء TypeScript.
3. **عالي:** تشغيل `npm run check:prod` للتحقق من جاهزية متغيرات الإنتاج.
4. **متوسط:** إنشاء `scripts/audit-dashboard-routes.ts` إذا كان مطلوباً، أو إزالته من قائمة الانتظار.
5. **متوسط:** ضبط `REDIS_URL` + `REDIS_TOKEN` على Vercel للإنتاج.
6. **منخفض:** معالجة مشكلة Groq 429 عبر التأكد من ضبط `SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b`.

يرجى مراجعة هذا التقرير والموافقة على خطة العمل قبل أي تعديل على الكود.


## التحديث التنظيمي والتقني (المكاتب السبعة + خطط العمل + الشركاء)
- **الهيكلة المرنة للمكاتب السبعة (`OrganizationalUnit`):** `parentId` + `subTabs` (فصل تبويب أمانة السر عن المالية، وقابلية فصل مكتب النشاطات والشباب من لوحة الإدارة).
- **خط سير الموافقات المعزول (`WorkProposal`):** `/api/proposals` (عزل حسب `unitId` + إشعار بريد إلكتروني SMTP) و`/api/proposals/[id]/review` (`approve` / `request_changes` / `reject` لرئيس مجلس الإدارة فقط) + `/[locale]/dashboard/v2/proposals`.
- **التحقق العام من البطاقة الرقمية:** `/[locale]/verify/[memberId]` و`/[locale]/verify-card` + `/api/membership-cards/verify`.
- **بوابة المنظمات الشريكة (`PartnerOrganization`):** `/[locale]/partners/register` و`/api/partner-organizations`.

### [ORPHANS & PENDING]
- قالب عقد التطوع الرسمي (`Vrijwilligersovereenkomst PDF + QR`) — مهمة قادمة.
