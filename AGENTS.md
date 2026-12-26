# AGENTS.md — Project-wide rules for AI agents

> **Always read this file first** before making any changes.

## 🎯 Golden Rule

**EVERY change must be applied ACROSS ALL parts of the project:**
- ✅ **Web app** — `src/` (Next.js + i18n)
- ✅ **Mobile app** — `mobile/` (Expo React Native, separate i18n)
- ✅ **API routes** — shared between web + mobile
- ✅ **i18n keys** — if added to web, also add to mobile (and vice versa)
- ✅ **Prisma schema** — changes affect both web API and mobile API calls

## ⚖️ Parity Rule (قاعدة التزامن الدائم بين الويب والموبايل)

**أي ميزة أو تعديل في Backend / API / DB / صلاحيات / ترجمات يجب تنفيذه على الويب (`Next.js`) وتطبيق الموبايل (`Expo`) في نفس الجلسة وبالتوازي قبل اعتبار المهمة مكتملة أو تنفيذ `git commit`.**

لا تُعتبر أي مهمة مكتملة إلا إذا تم تطبيق التغيير على:
- الويب: `src/` (Next.js + i18n + API routes)
- الموبايل: `mobile/` (Expo React Native + i18n + screens)
- i18n: `messages/{ar,en,nl}.json` AND `mobile/i18n/{ar,en,nl}.json`
- Prisma schema (إن وجد) → ملف SQL ترحيل في `prisma/sql-migrations/`

## 📤 Git Rule (مهم جداً)

**كل تعديل للمشروع على الهارد ديسك لازم:**
1. ✅ يترفع للمستودع العام الأساسي `https://github.com/Salim-Grav/S-R-CoreSync-S.G.N.git` (عام/Public)
   > 📌 **تحديث ١٠ كانون الأول ٢٠٢٦:** المستودع السابق `S-R-CoreSync/SR-SGN` ما عاد متاحاً (خاص والحساب مو عضو فيه).
   > أُعيد رفع المشروع بالكامل إلى `Salim-Grav/S-R-CoreSync-S.G.N` بتاريع نظيف (كوميت واحد) لأن تاريخ المستودع القديم كان يحتوي `.env` فمنع GitHub الرفع (secret scanning).
   > 📦 `Salim-Grav/SGN` بقي نسخة احتياطية مطابقة (نفس الكوميتات) — الأساسي هو `S-R-CoreSync-S.G.N`.
   > 🔑 **مطلوب بعد الرفع:** إضافة السرّ `CRON_SECRET` في GitHub → Settings → Secrets → Actions، وربط مشروع Vercel بالمستودع الجديد (Settings → Git).
   > 💾 التاريخ القديم محفوظ محلياً بفرع `legacy-history` (وريموت `legacy-origin`).
2. ✅ يتحدث رابط الزبون بعد الـ push: `https://sgn-drab.vercel.app`
3. ✅ `git add -A && git commit -m "وصف التعديل" && git push`

## 🔒 قاعدة العزل اللغوي الصارم والمطلق (ممنوع التعديل عليها نهائياً دون إذن مسبق)

**أمر صارم ودائم من صاحب المشروع:**
1. **القسم الإنجليزي (`/en`):**
   - أحرف إنجليزية فقط.
   - أرقام لاتينية/غربية فقط (`1, 2, 3...`) وبخط لاتيني (`system-ui, sans-serif`).
   - ممنوع منعاً باتاً ظهور أي كلمة، حرف، رقم، أو خط عربي.
2. **القسم الهولندي (`/nl`):**
   - أحرف هولندية فقط.
   - أرقام لاتينية/غربية فقط (`1, 2, 3...`) وبخط لاتيني (`system-ui, sans-serif`).
   - ممنوع منعاً باتاً ظهور أي كلمة، حرف، رقم، أو خط عربي.
3. **القسم العربي (`/` أو `/ar`):**
   - أحرف عربية نقية فقط.
   - **أرقام قياسية غربية/لاتينية (`0-9`) في كافة اللغات (ar, nl, en) — MUST ALWAYS use standard Western/Latin digits (0-9) for ALL locales including Arabic (ar), Dutch (nl), and English (en). NEVER use Eastern Arabic-Indic numerals (٠-٩) or locales like ar-EG-u-nu-arab.**
   - **Always append `-u-nu-latn` when formatting dates/numbers with an Arabic locale (e.g., `ar-EG-u-nu-latn` or `ar-NL-u-nu-latn`).**
   - ممنوع منعاً باتاً استخدام الأرقام الهندية/الشرقية (٠-٩) أو locales مثل `ar-EG-u-nu-arab`.
   - خط `Almarai` العربي النقي.
   - ممنوع منعاً باتاً ظهور أي مقال هولندي أو إنجليزي غير مترجم.
4. **تحذير للمطور / وكلاء الذكاء الاصطناعي:**
   - **ممنوع بتاتاً التعديل الجذري على هذه التعديلات أو دوالها (`formatLocalizedDigits`, `formatLocalizedNumber`, `isPureLocaleText`, `language-guard.ts`) إلا بعد سؤال وموافقة شخصية ومباشرة من صاحب المشروع.**

## 🗣️ لغة الحوار

**لغة الحوار الأساسية هنا هي العربية (اللهجة السورية).** كل الشرح والتعليمات والتواصل يكون بالعربي.

## 🤝 قواعد التواصل مع المستخدم

1. **اللغة:** كل ردودك وشروحاتك تكون باللغة العربية فقط وبأسلوب مبسط وغير تقني. تجنب المصطلحات التقنية الصعبة ما أمكن.
2. **التنفيذ الهادئ:** عند تنفيذ التغييرات البرمجية، نفّذها بهدوء دون سرد تفاصيل الكود أو شرح الخطوات التقنية للمستخدم.
3. إذا طلب المستخدم تفاصيل تقنية، قدمها ببساطة وبشكل مختصر.

## 🏗 Project Structure

```
SGN/                          # ← Web app (Next.js 16 + i18n + Tailwind)
  src/
    app/                      # Routes: [locale]/ + api/
    components/               # React components
    lib/                      # Shared libraries
    messages/                 # Web i18n (ar.json, en.json, nl.json)
  mobile/                     # ← Mobile app (Expo React Native)
    app/                      # Screens (uses useI18n() hook)
    constants/                # Colors, API URL, config
    i18n/                     # Mobile i18n (ar.json, en.json, nl.json)
    lib/                      # i18n engine, API client
  prisma/                     # Database schema (shared)
  public/                     # Static files
```

## 📡 Deployment Target

| Target | URL | How |
|--------|-----|-----|
| **Vercel** | `https://sgn-drab.vercel.app` | `vercel --prod` |
| **Mobile APK/IPA** | N/A | `cd mobile && npm run build:android` |

> `sy-nl.org` هو موقع خارجي لجلب المعلومات والأخبار فقط — ليس من مشروعنا.

> 🚨 **قاعدة أمان إلزامية — لا ترفع ملفات `.env` إلى Vercel:**
> ملف `.vercelignore` في جذر المشروع يستثني `.env` و`.env.*` (ما عدا `.env.example`).
> **لا تحذف هذا السطر ولا تعطّل الملف.** السبب الحقيقي لعطل 18 نوفمبر 2026 (كل الصفحات 500):
> رُفع `.env.production` مع النشر وفيه قيم بديلة `[SENSITIVE]`، فقرأها Next.js في الإنتاج
> وكسر `DATABASE_URL` / `TURSO_DATABASE_URL` / `NEXTAUTH_URL` → `TypeError: Invalid URL`.
> متغيّرات الإنتاج تُضبط **فقط** من لوحة Vercel (Settings → Environment Variables).
> للتشخيص: `vercel curl <url>` (لأن روابط الدفعات محمية بـ SSO) + `GET /api/health`.

### 🔑 المتغيّرات الإلزامية على Vercel (تحقّق منها قبل أي نشر)

| المتغيّر | لماذا إلزامي |
|----------|--------------|
| `NEXTAUTH_SECRET` | توقيع جلسات NextAuth. **لا يوجد سرّ افتراضي في الكود** (كان موجوداً ومنشوراً = ثغرة تزوير جلسات). إن غاب: الجلسات تُفقد عند كل إعادة تشغيل. |
| `NEXTAUTH_URL` | `https://sgn-drab.vercel.app` — بدونه تحذيرات NextAuth وروابط دخول خاطئة. |
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` | قاعدة الإنتاج. |
| `CRON_SECRET` | `/api/sync` للمهمة المجدولة (`x-cron-secret` أو `Authorization: Bearer`). ✅ **مضاف في GitHub → Settings → Secrets → Actions منذ 19 نوفمبر 2026** — تم التحقق بتشغيل يدوي (run #178) رجع `HTTP 200` لكل المصادر السبعة. |
| `SGN_ADMIN_SECRET` | مسارات `/api/admin/*`. |
| `MOBILE_TOKEN_SECRET` | توقيع توكن الموبايل (HMAC). |
| `BLOB_READ_WRITE_TOKEN` | **(اختياري لكن مُوصى به)** تخزين صور المزامنة في Vercel Blob بدل الـhotlink — يُفعَّل تلقائياً عند وجوده فقط (`src/lib/sync/media.ts`). إن غاب: الصور تبقى روابط خارجية عبر `/api/media`. |

> 🔌 **فحص التكاملات بأمر واحد (١٣ كانون الأول ٢٠٢٦):** `npm run check:integrations` يطبع حالة كل تكامل (قاعدة البيانات، Redis، Blob، فيسبوك، Mollie، AI، الرؤية، ترجمة المزامنة) بلا كشف أي سرّ، ويشرح ما ينقص بالضبط. `--json` للآلة، أو باسم التكامل فقط: `npm run check:integrations -- redis`.
| `REDIS_URL` + `REDIS_TOKEN` | **إلزامي في الإنتاج** لحدّ الطلبات المشترك بين نسخ Vercel (`src/lib/redis.ts` + `src/lib/rate-limit.ts`). يُقبَل أيضاً `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`. بدونه تُظهر `/api/health` الحالة `degraded` و`rateLimit.store=memory`، ويفشل فحص جاهزية الإنتاج. |
| `GROQ_API_KEY` + `AI_PROVIDER=groq` | كل ميزات الذكاء الاصطناعي. |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` / `FACEBOOK_PAGE_ID` / `FACEBOOK_PAGE_TOKEN` | مزامنة فيسبوك + زر ربط الصفحة. |
| `SMTP_*` | بريد إعادة تعيين كلمة السر. |
| `WHATSAPP_TOKEN` + `WHATSAPP_INSTANCE_ID` | إرسال رموز OTP. |

> 🚨 **قاعدة دائمة:** لا تكتب أي سرّ داخل الكود (لا كقيمة افتراضية ولا fallback). أي سرّ يُضاف كمتغيّر بيئة فقط.
>
> ✅ **جاهزية الإنتاج:** `npm run check:prod` يتحقق من الأسرار الإلزامية وRedis دون كشف القيم. راجع `docs/PRODUCTION-READINESS.md`.

> 💳 **المدفوعات الإلكترونية (Mollie / iDEAL) — مؤجّلة (١٣ كانون الأول ٢٠٢٦):**
> الكود موجود ومُختبَر (`/api/payments/create-checkout`, `/api/payments/webhook`, `src/lib/payments/mollie.ts`). **صفحة `/pricing` صارت تنشئ طلب دفع حقيقياً** على الخادم: بلا مفتاح Mollie تعرض بيانات التحويل البنكي + رمز مرجعي (`SGN-XXXXXX`)، ومع المفتاح تُحوّل لصفحة Mollie. **لا يوجد «تم الدفع» وهمي** (أُزيل زر Mollie الوهمي من تطبيق الموبايل أيضاً).
> لكن **`MOLLIE_API_KEY` ليس مطلوباً ولا مضبوطاً** في `.env` ولا على Vercel، وليس ضمن جدول المتغيّرات أعلاه — لا يُضاف إلا عند تفعيل الدفع الإلكتروني فعلياً (وقتها يُضاف السطر هنا وفي `.env.example` + إعادة نشر + تجربة `test_`).
### 🎟️ العضوية المدفوعة (١٣ كانون الأول ٢٠٢٦)

الباقات موجودة في السوق لكن لم يكن لها أي أثر في قاعدة البيانات. الآن:

| العنصر | التفاصيل |
|---|---|
| الحقول | `Member.plan` (`supporter`/`vip_monthly`/`vip_yearly`/`silver`/`gold`) + `membershipStartedAt` + `membershipExpiresAt` |
| الترحيل | `prisma/sql-migrations/0004_member_membership.sql` (مطبَّق على Turso ✅) |
| القواعد | `src/lib/membership.ts` — مصدر واحد: الباقات المسموحة، مدة كل باقة (٣٠ للشهري / ٣٦٥ للسنوي)، حساب تاريخ الانتهاء، `membershipState` (active/expired/none)، سقف ٥ سنوات |
| التفعيل | **يدوي من الإدارة** بعد وصول التحويل: `/[locale]/dashboard/members` → تعديل العضو → بطاقة «العضوية المدفوعة» (الباقة + تاريخ الانتهاء، واتركه فارغاً ليُحسب) |
| الـAPI | `PATCH /api/members/[id]` يقبل `plan` و`membershipExpiresAt`؛ `plan:"none"` يلغي العضوية؛ أي باقة غير معروفة ⇒ ٤٠٠ بلا كتابة |
| للمستخدم | بطاقة العضوية في `/[locale]/dashboard/member-profile` (الباقة + الحالة + المتبقي) وفي `mobile/app/member-profile.tsx` |
| i18n | namespace `paidMembership` في `messages/*` و`mobile/i18n/*` |
| ⚠️ ملاحظة | التفعيل **لا يمنح صلاحيات تلقائياً** (لا ربط بين الباقة و`User.role`) — ربط الصلاحيات قرار منفصل |


## 🔄 Auto-update the Client URL

Before building the mobile app for production:
```bash
cd mobile && npm run set:prod
```
This changes `mobile/constants/config.ts` to use `https://sgn-drab.vercel.app`.
- `npm run set:dev` → switches back to `http://localhost:3000`
- The `build:android` / `build:ios` / `build:web` scripts run `set:prod` automatically.

## 🌐 i18n Rule

- **Web i18n** → `messages/{ar,en,nl}.json` (600+ keys, 40+ namespaces)
- **Mobile i18n** → `mobile/i18n/{ar,en,nl}.json` (60+ keys, 12 namespaces)
- **Shared keys** must exist in BOTH web and mobile i18n files.
- **New feature** → add i18n keys to web AND mobile message files.
- **API routes** → use `getApiMessage(locale, key)` from `@/lib/api-messages`.

## 🗄 Database

- Schema: `prisma/schema.prisma` (shared for all parts)
- Local: SQLite (`prisma/dev.db`)
- Production: Turso (libsql) — set `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`
- Sync: `prisma db push` بعد أي تعديل على المخطط (محلياً فقط)
- **ترحيلات SQL للإنتاج (١٦ كانون الأول ٢٠٢٦):** `npm run build` لا يكتب في قاعدة البيانات إطلاقاً؛ يولّد Prisma Client ثم يبني Next.js فقط. تطبيق الترحيلات والـseed يتم صراحةً عبر `npm run db:deploy` (أو `npm run db:deploy:local` محلياً)، ويشغّل `scripts/31-migrate.mjs` الذي يطبّق ملفات `prisma/sql-migrations/NNNN-*.sql` ويسجّلها في `_sgn_migrations`.
  - **أي تعديل على `prisma/schema.prisma` يجب أن يقابله ملف SQL جديد** في `prisma/sql-migrations/` وإلا لن يصل التغيير إلى الإنتاج.
  - الأوامر: `npm run db:migrate:sql -- --status` (عرض المطبَّق/المعلّق)، `-- --dry-run`، `-- --target=local|turso`.
  - الملفات تُنفَّذ داخل `batch` ذرّي؛ اجعلها idempotent (`IF NOT EXISTS`) حيث أمكن.
- **حالة الترحيل (17 نوفمبر 2026):** ✅ تمت مزامنة جميع 47 جدولاً إلى قاعدة Turso `sgn-setup-srcoresync.aws-eu-central-1.turso.io` بنجاح (أعداد الصفوف متطابقة). `src/lib/db.ts` يختار Turso تلقائياً في الإنتاج عند توفر المتغيّرين. `prisma/dev.db` ما زال محلياً للتطوير (gitignored، غير متعقّب). الإنتاج (Vercel) يستخدم Turso (hasTursoUrl=true, hasTursoToken=true).

> 🚨 **تحذير تاريخي (تم حلّه):**
> كان الإنتاج على Vercel يعمل بـ SQLite محلي (503 عند حذف dev.db). **تم الترحيل إلى Turso في 17 نوفمبر 2026** — الإنتاج الآن يستخدم Turso (hasTursoUrl=true). `prisma/dev.db` ما زال موجوداً محلياً للتطوير (gitignored)، ولا يُرفع للمستودع.

## 🧪 Build Checklist

1. `npm run build` — web app compiles (0 TypeScript errors, no production DB writes)
2. `cd mobile && npx tsc --noEmit` — mobile compiles (module-not-found for native libs OK)
3. `npm run i18n:check` — يمنع إضافة نصوص عربية جديدة (خط أساس + ratchet)
4. Verify new pages have nav links in `top-bar.tsx`, `site-header.tsx`, `footer`
5. `npm run audit:content -- --pages=2 --limit=100` — فحص قراءة فقط لجودة الترجمة والصور

## 🚀 النقل بلا تأخير (SHIP)

- `npm run ship -- "وصف التعديل"` = فحوصات (i18n + typecheck + build) ← commit/push ← انتظار نجاح نشر Vercel ← فحص الرابط الحي.
- `npm run ship:fast -- "..."` يخطي الـ build المحلي (CI وVercel يبنيان).
- **مصدر البيانات واحد هو Turso**: `.env` المحلي فيه `USE_TURSO=1`، فيقرأ المطوّر ويكتب في نفس قاعدة الإنتاج. `src/lib/db.ts` يدعم هذا العلم صراحةً.
- `npm run data:push` ينسخ `dev.db` إلى Turso بـ **UPSERT بعد تأكيد**، و `--dry-run` للمعاينة. **ممنوع `scripts/copy-local-to-turso.ts`** لأنه يمسح الجداول (أُضيف حاجز `--force`).
- المزامنة تعمل كل **ساعة** (`sync.yml`) وأيضاً بعد كل CI ناجح (`workflow_run`).
- `/api/news` و `/api/health` يرجّعان `Cache-Control: no-store` حتى لا يظهر كاش قديم كأنه تأخير في النشر.

> ⚠️ **Node.js version**: المشروع يتطلب **Node 22 LTS**. `.nvmrc` يحتوي `22`. على Windows (nvm-windows): `nvm use 22.22.3` (أو `nvm use 22`). **لا تستخدم** Node v27 alpha (موجود في `C:\Program Files\nodejs`) — يسبب فشل build. CI يستخدم Node 22 (`.github/workflows/ci.yml`).

> ⚠️ **مهم — مسار المشروع يحتوي على الرمز `&`:**
> الأمر `npm run dev` يفشل داخل `cmd` لأن `node_modules/.bin/next.cmd` لا يتعامل مع `&`.
> استخدم بدلاً منه:
> ```bat
> node "node_modules\next\dist\bin\next" dev -p 3000 --webpack
> ```
> أو شغّل `scripts\windows\start-dev-environment.bat` / `restart-dev.bat`.
>
> 🚨 **`--webpack` إلزامي — لا تحذفه:**
> بدون `--webpack` يستخدم Next.js 16 **Turbopack**، واللي يفشل على Windows عندما يحتوي مسار المشروع على `&`
> (حالتنا: `S&R CoreSync`). النتيجة: `/` تعمل، لكن **كل** `/api/*` و`/[locale]/*` ترجع **404**
> (بما فيها `/api/auth/session` → خطأ next-auth `Unexpected token '<'`، و`/api/health`).
> الحل الوحيد: `--webpack`. (تم تشخيصه 18 نوفمبر 2026.)

## 🔄 SGN Workflow — من فكرة إلى نشر

```
┌─ 1. فكرة (Issue / GitHub Project) ─────────────────┐
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 2. تحليل + تقسيم (15 د) ──────────────────────────┐
│  - شو المطلوب؟                                      │
│  - يحتاج تغيير Prisma؟ i18n؟ Web/Mobile/كلاهما؟    │
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 3. فرع جديد ──────────────────────────────────────┐
│  fix/الموضوع  أو  feat/الميزة                       │
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 4. تنفيذ (Deep Work — 90 د) ──────────────────────┐
│  برمجة + i18n + اختبارات                             │
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 5. تدقيق (10 د) ─────────────────────────────────┐
│  npm run build + lint + test:run                    │
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 6. رفع + نشر (دقيقة) ────────────────────────────┐
│  SGN Sync & Deploy.lnk (double click)               │
└─────────────────┬───────────────────────────────────┘
                  ▼
┌─ 7. مراجعة بعد النشر (5 د) ───────────────────────┐
│  افتح الموقع وتأكد الشغل تمام                        │
└─────────────────────────────────────────────────────┘
```

## ⚡ Critical Patterns

- **Next.js 16**: `params` is `Promise` — must `await` in API routes and page components
- **Auth**: `getServerSession(authOptions)` (NEVER `getServerSession()` without authOptions)
- **API i18n**: `tReq(req, key)` or `getApiMessage(locale, key, vars)` — NEVER hardcoded Arabic
- **Hydration**: `suppressHydrationWarning` + `mounted` state for client-only values (theme, etc.)
- **Responsive**: RTL-first for Arabic, LTR for English/Dutch
- **Ports**: Web dev = `:3000`, Web prod (محلياً) = `:3000` (Docker = `:3001`), Mobile dev = `http://localhost:3000/api`
- **AI Chatbot**: `POST /api/chat/ai` — uses Ollama (`qwen2.5:7b`, local); system prompt defines assistant as Syrian community expert; rate-limited (30 msg/min); saves to `ChatAISession` + `ChatAIMessage` tables
- **AI Switch (Gemini → Ollama / Anthropic)**: All AI features now default to **Ollama** (`qwen2.5:7b`) locally. In production, the system supports **Anthropic (Claude)** via Vercel AI Gateway or **OpenAI**. Configure via `AI_PROVIDER`, `ANTHROPIC_BASE_URL`, and `ANTHROPIC_CUSTOM_HEADERS`.
- **Ollama Models**: `ollama pull qwen2.5:7b` (~4.7GB, excellent Arabic) for text; `ollama pull llava:7b` (~4.5GB) for vision (ID extraction). Must be running (`ollama serve`) before using any AI features.
- **RAG (Retrieval Augmented Generation)**: `src/lib/ai/rag.ts` — extracts keywords from user question, searches News (Post), Events, and Volunteer tables; injects results into system prompt for fact-aware answers
- **Mobile Chat**: `mobile/app/(tabs)/messages.tsx` — 4th tab in mobile app; AI chat with suggested questions, message bubbles, typing indicator; uses `mobile/lib/chat.ts` API functions. **Direct Chat**: `mobile/app/direct-chat.tsx` — peer-to-peer messaging between members/service providers with **Push Notifications** via Expo.

## 📡 Sync System — جلب الأخبار (مهم جداً لا تحذف)

### المصادر
| المصدر | النوع | الحالة | الموقع |
|--------|-------|--------|--------|
| sy-nl.org | Webpage scraping | مُفعّل | `https://www.sy-nl.org/nbdh-aljalyh` |
| YouTube | RSS Feed | مُفعّل | قناة `UCgsEr_WQEnuymVqvTWXqmtw` |
| Facebook | Graph API | مُفعّل | `DeSyrischeGemeenschapInNederland` |

### الملفات الأساسية
- **إعدادات المصادر**: `src/lib/sync/types.ts` — `DEFAULT_SOURCES`
- **محرك السينك**: `src/lib/sync/index.ts` — `runSync()`
- **استخراج المقالات**: `src/lib/sync/extractor.ts`
- **فيسبوك**: `src/lib/sync/facebook.ts` (يحبّذ `pages_read_engagement`)
- **الحفظ بقاعدة البيانات**: `src/lib/sync/db-sync.ts` (يدعم منع التكرار)
- **تحميل الوسائط**: `src/lib/sync/media.ts` (يدعم Vercel Blob + محلي)
- **تصنيف بالذكاء الاصطناعي**: `src/lib/sync/categorizer.ts` (fallback: كلمات مفتاحية)

### كيفية تشغيل المزامنة
```bash
# مسح كل المقالات وجلب جديد (⚠️ يحذف الموجود)
SKIP_CONFIRMATION=true npx tsx scripts/04-reset-and-sync.ts

# مزامنة فيسبوك فقط (يحترم التوكن من .env)
npx tsx scripts/01-sync-facebook.ts

# أو عبر API (يتطلب admin auth):
curl -X POST http://localhost:3000/api/sync
```

### 🌍 ترجمة أخبار الجالية إلى `/en` و `/nl`
مصادر الجالية (`sy-nl.org` + `youtube` + `facebook-sgn`) صارت `translate: true` في
`DEFAULT_SOURCES`، فتنتج المزامنة صفاً مستقلاً لكل لغة (نفس `sourceKey`) بدل
الاعتماد على الصف العربي وحده. بدون ذلك كان قسم الجالية وشريط الأخبار في
القسمين الإنجليزي والهولندي شبه فارغين.

| العنصر | التفاصيل |
|---|---|
| المنطق | `src/lib/sync/community-translations.ts` — `backfillCommunityTranslations()` (قابل للاستئناف) |
| الأرشيف | `npm run ai:backfill-community` (متغيرات: `BACKFILL_LIMIT`, `BACKFILL_TARGETS`, `BACKFILL_MAX_MS`, `BACKFILL_DELAY_MS`, `BACKFILL_QUOTA_WAIT_MS`) |
| الجدولة | `.github/workflows/sync.yml` → مهمة `translate-community` تستدعي `POST /api/cron/translate-community` (محمي بـ`CRON_SECRET`) دفعة كل ساعة |
| قاعدة | `facebook-sgn` بلا `sourceLanguage` لأن منشورات الصفحة مختلطة (عربي/هولندي) — الكشف لكل منشور أدقّ |
| ملاحظة | `summary` لا يُنسخ للصف المترجم (كان سيظهر نص عربي في `/en` و`/nl`) |
| حدود | حصة Groq المجانية محدودة؛ عند نفادها تتوقّف الدفعة بنظافة ويكمل التشغيل التالي (تدوير النماذج يضاعف المتنفّس) |

## 🧑‍🤝‍🧑 أعضاء مجلس الإدارة

| الحقل | القيمة |
|-------|--------|
| العدد الإجمالي | 24 ✅ |
| في SQLite | 24 عضو |
| في Turso | 24 عضو |
| الصور | موجودة في `public/images/board/` |

### قائمة الأعضاء (حسب الترتيب)
1. عبد المنعم الشامان — رئيس مجلس الإدارة
2. صالح المحمد حنايا — نائب رئيس مجلس الإدارة
3. خالد فيصل الطويل — الأمين العام للجالية
4. محمد سليم عزيزة — عضو مكتب الأمانة العامة (المسؤول التقني) ✅ **(تمت الإضافة 26 يونيو 2026)**
5. محمد رائد كعكة — رئيس المكتب المالي
6. أحمد الحرفي — عضو مكتب الأمانة العامة (المسؤول التنظيمي)
7. هدى الحلاق — مديرة المكتب الإعلامي
8. رائد دهموش المشهور — مسؤول العلاقات الخارجية
9. محمود الناصر — مسؤول العلاقات الدولية
10. عمر النويلاتي — مسؤول النشاطات
11. رابعة الزريقات — مسؤولة الشؤون القانونية
12. فاتن رحال — رئيسة مكتب شؤون المرأة والأسرة
13. حسن الحسن قطيني — مسؤول رواد الأعمال
14. نبيل حاج حسين — مسؤول الصحة والدعم النفسي
15. بلال الرفاعي — مسؤول الصحة والدعم النفسي
16. محمد مصطفى سمهاني — مسؤول العلاقات الدولية
17. نهاد سويد — مسؤول العلاقات العامة
18. محمد أكرم الجنيدي — مسؤول الطلاب والتعليم
19. يوسف درويش — لجنة الرقابة الداخلية
20. محمد ربيع الجنيدي — المجلس الاستشاري
21. وسيم حسان — المجلس الاستشاري
22. ماهره الطواشي — المجلس الاستشاري
23. ريمه الحربات — المجلس الاستشاري
24. فراس هاني عابدين — المجلس الاستشاري

### تعديلات سابقة
- **صورة أحمد الحرفي:** تم تصحيح المسار من `ahmad_alharfi.png` → `Ahmad_Al_Herafi.jpg`
- **إضافة محمد سليم عزيزة:** تمت 26 يونيو 2026 (UUID: `ab43e716-735c-487c-a1fb-5fbb71f88012`)

### نتائج آخر مزامنة (26 يونيو 2026)
- **sy-nl.org**: 25 مقالة ✅
- **YouTube**: 13 فيديو ✅
- **Facebook**: 31 منشور ✅
- **الإجمالي**: 69 خبر في قاعدة البيانات (تم حذف 10 مقالات وهمية)
- قاعدة البيانات: `prisma/dev.db` (SQLite محلياً)

### 👤 ربط حسابات أعضاء المجلس (19 نوفمبر 2026)

> كان أعضاء المجلس الـ٢٤ **بلا حسابات أصلاً**، ولا بريد/جوال مسجّل للتواصل معهم.
> أُضيفت حقول `email`, `phone`, `userId`, `role`, `invitedAt` إلى `board_members`
> (محلياً عبر `prisma db push`، وعلى Turso عبر `ALTER TABLE`).

- **اللوحة:** `/[locale]/dashboard/board` — حقول بريد/جوال/دور لكل عضو، زرّا دعوة (بريد/واتساب)، وقائمة لربط الحساب يدوياً.
- **الربط التلقائي:** عند دخول أي حساب OAuth ببريد مطابق لبريد عضو المجلس، يُربط `User.id` بالسجل ويُمنح الدور المحدد (`src/lib/auth.ts` → `jwt`).
- **الدور الافتراضي:** `member`؛ القيم المسموحة: `admin | moderator | contributor | member` (`src/lib/board-admin.ts`).
- 🔐 **الربط التلقائي ببريد موثّق فقط (١٣ كانون الأول ٢٠٢٦):** قدّم `jwt` في `src/lib/auth.ts` ببوابة `src/lib/email-trust.ts`. البريد يُعتبر موثّقاً إذا صرّح المزوّد بذلك (Google/Apple `email_verified`) أو كان المزوّد لا يُرجع إلا بريداً موثّقاً (Facebook / Azure AD). **دخول بكلمة سر (Credentials) أو مزوّد بلا تصريح ⇒ لا ربط تلقائي ولا منح دور** (يُسجَّل `warn`). العضو المرتبط مسبقاً لا يُعاد ربطه. مخرج طارئ: `AUTOLINK_ALLOW_UNVERIFIED=1` على Vercel (افتراضياً مغلق) — استخدمه فقط إن تعطّل دخول عضو إدارة بسبب مزوّد لا يرسل حالة التوثيق، ثم أزل العضو/أعد الربط يدوياً من `/[locale]/dashboard/board`.
- **الدعوة:** `POST /api/board/[id]/invite` بجسم `{ channel: "email" | "whatsapp", locale }` — ترسل رابط `/login` وتسجّل `invitedAt`.
- **🔒 الخصوصية:** `GET /api/board` عام، لكنه **يحذف** `email/phone/userId/role/invitedAt` للزائر؛ هذه الحقول تُرسل للمشرف فقط.
- **مفاتيح i18n:** namespace `boardAdmin` في `messages/*.json` و`mobile/i18n/*.json` (قوالب الدعوة + نصوص اللوحة).
- **أول دعوة فعلية (١٩ تشرين الثاني ٢٠٢٦):** `m.salim.aziza@gmail.com` ← محمد سليم عزيزة، أُرسلت بالبريد ✅ (`invitedAt` مسجّل). لا يملك حساباً بعد؛ **دوره `admin`** على Turso والمحلي، فيُمنح صلاحية إدارية كاملة تلقائياً عند أول دخول بجوجل/فيسبوك.

### 🔑 Google OAuth (٢٠ تشرين الثاني ٢٠٢٦)
- المشروع القديم `367735251306` ما زال بلا صلاحية لنا؛ استُبدل بمشروع **`argon-tractor-497310-h8`** («My First Project»).
- Client ID الجديد: `773907384875-0r5bmct2c6je78gpqa1r6ee2sam2frfb.apps.googleusercontent.com` — والسرّ مخزّن **فقط** في `.env` ومتغيّرات Vercel (production + preview)، لا في الكود.
- مسارات مسموحة: `https://sgn-drab.vercel.app/api/auth/callback/google` و`http://localhost:3000/api/auth/callback/google`.
- شاشة الموافقة `External`، وحالة النشر **«In production» منذ ٢٠ تشرين الثاني ٢٠٢٦** — التطبيق متاح لأي حساب جوجل بلا قائمة Test users (اُكملت صفحة Branding بالبيانات التالية: الاسم، البريد الداعم، رابط الرئيسية، ورابطي الخصوصية والشروط، ونطاق `sgn-drab.vercel.app`). لم تُطلب مراجعة verification لأن النطاق واحد، ولا يوجد شعار، والنطاقات `openid/email/profile` غير حساسة.
- المستخدمون المسموحون سابقاً في وضع Testing: `m.salim.aziza@gmail.com` — لم يعودا قيد الحاجة الآن.
- الدخول بجوجل جُرّب فعلياً وأنشأ جلسة (`provider: google`) ✅.

### 📇 بيانات تواصل المجلس (٢٠ تشرين الثاني ٢٠٢٦)
- أُضيفت جوالات **١٤ عضواً** إلى `board_members` في المحلي وTurso بصيغة `+31...` (الجدول محفوظ في `C:\Users\msali\AppData\Local\Temp\opencode\board-contacts-collected.md`).
- **لم تُرسل الدعوات:** بوابة `ultramsg` موقوفة (`Your instance has been Stopped due to non-payment`)؛ `invitedAt` مُبقى فارغاً عمداً بقرار من صاحب المشروع.
- **ما زال ٩ أعضاء بلا بيانات:** رابعة الزريقات، فاتن رحال، حسن الحسن قطيني، نبيل حاج حسين، بلال الرفاعي، يوسف درويش، محمد ربيع الجنيدي، وسيم حسان، محمد أكرم الجنيدي.
- ⚠️ **معرّفات `id` تختلف بين المحلي وTurso** — أي تحديث دفعات لازم يطابق بـ`nameAr` لا بـ`id`.
- ✅ **إصلاح ٢٠ تشرين الثاني ٢٠٢٦:** `sendWhatsAppMessage` صار يتحقق من `sent` في استجابة Ultramsg ويرجّع `boolean`، و`POST /api/board/[id]/invite` لا يسجّل `invitedAt` إلا بعد نجاح الإرسال (وإلا `502`).
- 📄 أُضيفت صفحتا `/[locale]/privacy` و`/[locale]/terms` (مفاتيح `legal` في web + mobile، مع روابط في الفوتر) — مطلوبتان لإتمام Branding ونشر تطبيق جوجل.
- 🔓 حالة تطبيق جوجل صارت `In production` (لا قيود Test users)، فلا حاجة لبريدات الأعضاء لإتمام الدخول.
- 🔑 **ربط ٢٠ تشرين الثاني ٢٠٢٦ (تحديث نهائي):** حساب جوجل الذي يُرجعه OAuth فعلياً (Google sub `106963249124931593074`) — وليس `itools.tr@gmail.com` كما كان يُظن. جرى حذف ربط Google الخاطئ، وتفعيل `allowDangerousEmailAccountLinking: true` لمزوّد Google، وربط عضو «محمد سليم عزيزة» بـ`User.id = cmwndhqg3000008l6z7rp2wm1` مع منح دور `admin` على Turso. الدخول مرّ فعلياً إلى `/dashboard` و`/dashboard/board` بدور `admin` ✅. حارس اللوحة يعيد إلى `/login?error=NoPermission` بدل الرئيسية، وتظهر أخطاء OAuth في صفحة الدخول، واستدعاءات `signOut` موحّدة على `/login`.
- ✅ **توكن فيسبوك (مُحدَّث ١٣ كانون الأول ٢٠٢٦):** صار **دائماً** (`expires_at=0`) ويعمل على الإنتاج — `GET /api/health?sources=true` يرجّع `facebook.status=ok, expiresAt=null`، وفحص `debug_token` محلياً يؤكد صلاحية `pages_read_engagement` وقراءة الصفحة «الجالية السورية في هولندا». (كان منتهياً في ٢٠ تشرين الثاني ٢٠٢٦ وأُعيد تجديده.)
- 📡 **٢٠ تشرين الثاني ٢٠٢٦ — خلل RSS عند Euronews:** خلاصة `https://www.euronews.com/rss?...` لا تحتوي أي `<media:content>` أو `<enclosure>` داخل العناصر، بل صورة الشعار فقط على مستوى القناة. لذلك المزامنة لا تستطيع جلب صورة لها. أُضيف السكربت `scripts/08-fill-euronews-og-images.mjs` (بإذن من صاحب المشروع) يقرأ `og:image` من صفحة كل مقال ويكتبه في `Post.image`، مع تحديد معدل وإعادة محاولة عند `HTTP 406` (حماية Euronews). التشغيل: `node --env-file=.env scripts/08-fill-euronews-og-images.mjs`. **النتيجة (٢٠ تشرين الثاني ٢٠٢٦):** ٣٤٨ من ٣٥٠ مقالاً حصلت على صورة حقيقية (`images.euronews.com`)؛ اثنان فشلا بـ`HTTP 406` فقط.
- 🖼️ **إصلاح صور ٢٠ تشرين الثاني ٢٠٢٦:** حُذفت ١٨٩ صورة Unsplash عامة كانت مكتوبة في `Post.image` (رابط واحد تكرّر ٤٨ مرة) — صار ٤٠٠ مقال بلا صورة يحصل على placeholder فريد بعنوانه بدل صورة تصنيف مكررة. مسار `fix-turso-images` صار يُنظّف بدل أن يكتب صوراً عامة. `resolveImage` لم يعد يستبدل `fbcdn` مسبقاً، وترتيب مرفقات فيسبوك صار يفضّل صورة المرفق على `full_picture`، واستثناء اللوجوهات في `extractor.ts` صار أشمل، و`SafeImage` يزامن `src` عند التنقل، وصفحة المقال تستخدم `object-contain` لإظهار الصورة كاملة، والرئيسية لم تعد تكرّر نفس المقالات في الأقسام الأربعة. **ما زال مطلوباً:** إعادة مزامنة المصادر لاستبدال الصور الفارغة بصور حقيقية.

## ⚠️ Prisma v7 API Changes (مهم)

- **PrismaLibSql constructor** يأخذ `Config` مباشرة (ليس `Client`):
  ```typescript
  // ✅ جديد
  const adapter = new PrismaLibSql({ url: tursoUrl, authToken: tursoToken });
  
  // ❌ قديم (Prisma v6)
  const client = createClient({ url: tursoUrl, authToken: tursoToken });
  const adapter = new PrismaLibSql(client);
  ```
- **`PrismaClient` لا ينفع كـ type** — استخدم `InstanceType<typeof PrismaClient>` بدلاً من `PrismaClient` في type annotations
- **import من `@prisma/client`** وليس `.prisma/client` (صلاح Vercel build)

## 🤖 Groq AI Provider

- **مجاني تماماً** — Llama 3.3 70B عبر API
- **30 RPM** (request per minute) — كافي للاستخدام العادي
- **تفعيل:** ضع `GROQ_API_KEY` في `.env` (احصل عليه من https://console.groq.com/keys)
- **الاستخدام:** `AI_PROVIDER=groq` في `.env` — يُكتشف تلقائياً قبل OpenAI
- **النموذج الافتراضي:** `qwen/qwen3.8-27b` (متاح فعلياً على الحساب؛ `llama-3.3-70b-versatile` يعطي 404 الآن)
- **ترجمة المزامنة فقط:** `SYNC_TRANSLATE_PROVIDER=groq` + `SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b` في `.env` وعلى Vercel. `openai/gpt-oss-120b` كان يستهلك حصة TPD (200k/يوم) في ساعتين فيُرجِع 504؛ و`qwen/qwen3.8-27b` رغم خفّته يتجاوز حد output-tokens/دقيقة (1000) عند مزامنة عدة مصادر فيُرجِع 429. `gpt-oss-20b` حصته أعلى بكثير (8000 tokens تُجدَّد كل ~ثانية) وجودته جيدة في ترجمة nl↔en↔ar. الشات/RAG يبقيان على `AI_PROVIDER` الخاص بهما.
- 🚨 **متغيران منفصلان، لا سطر واحد:** على Vercel يجب أن يكون `SYNC_TRANSLATE_PROVIDER=groq` متغيّراً و`SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b` متغيّراً آخر (Production + Preview). كتابتهما في متغيّر واحد يجعل المزوّد قيمة غير صالحة والموديل غير معرَّف، فتعود مشكلة 429. بعد تعديل المتغيرات لازم Redeploy.

## 👁️ Vision Provider (توصية الهوية في v2)

- الإنتاج يستخدم `GEMINI_API_KEY` + `GEMINI_VISION_MODEL=gemini-3.5-flash` على Vercel (Production + Preview، متغير عادي غير سري). بعد تغييره لازم Redeploy.
- `gemini-2.5-flash` و`gemini-2.5-pro` و`gemini-2.5-flash-lite` صارت **غير متاحة للمستخدمين الجدد** (404)؛ `gemini-3.8-flash` يعطي أحياناً 503/ضغطاً أو مهلة؛ `gemini-3.5-flash` هو المُجرَّب والشغّال حالياً.
- لا يوجد `OPENAI_API_KEY` ولا `ANTHROPIC_API_KEY` على Vercel، وGroq بلا موديل رؤية، وOllama غير متاح هناك — لذلك Gemini هو المزوّد الفعلي للرؤية.
- فحص سريع محمي بـ `CRON_SECRET`: `GET /api/ai/vision-check` (يُرجع `provider=gemini` عند النجاح)، و`GET /api/ai/vision-check?probe=1&model=gemini-3.5-flash` لتشخيص موديل واحد. السكربت: `node --env-file=.env scripts/check-vision-provider.mjs https://sgn-drab.vercel.app`.
- نتائج الذكاء الاصطناعي **مقترح فقط** (`identity_review`/`AIActivity` بحالة `pending`) — لا حفظ ولا موافقة آلية؛ المراجعة بشرية في لوحة v2.

### Facebook — معلومات مهمة
- **Page ID**: `943115162210802` (من `/me/accounts`)
- **التوكن**: موجود في `.env` كـ `FACEBOOK_PAGE_TOKEN` (مأخوذ من `/me/accounts` تجديد كل 60 يوم)
- إذا انتهى التوكن: استخدم `https://graph.facebook.com/v19.0/me/accounts?access_token={USER_TOKEN}` لاستخراج التوكن الجديد للصفحة
- صلاحية يحتاجها التوكن: `pages_read_engagement`
- 🛠️ **تجديد مضمون (System User دائم):** Meta Business Suite → https://business.facebook.com/settings/system-users → إضافة System User بدور Admin للصفحة → Generate Token بصلاحية `pages_read_engagement` (وتحقق منه بـ https://developers.facebook.com/tools/debug/accesstoken/). ثم ضع التوكن في ملف محلي (مثلاً `%TEMP%\opencode\fb-token.txt`) وشغّل:
  ```bat
  node --env-file=.env scripts/20-renew-facebook-token.mjs "C:\Users\msali\AppData\Local\Temp\opencode\fb-token.txt"
  ```
  السكربت يتحقق من الصلاحية والصفحة و`feed`، ثم يحدّث `.env` وكل متغيرات `FACEBOOK_PAGE_TOKEN` على Vercel تلقائياً. لا تضع التوكن داخل الكود ولا في سجل الأوامر.

#### ⚠️ تطبيقان مختلفان (مصدر إرباك متكرر)
| التطبيق | App ID | الاستخدام |
|---|---|---|
| **SGN Login** | `1378735874184374` | تسجيل الدخول بفيسبوك (OAuth) — سرّه موجود في `.env` |
| **SGN Sync** | `987463880745316` | توكن قراءة منشورات الصفحة — **سرّه غير موجود عندنا** |

**القاعدة:** توكن فيسبوك لا يمكن تمديده (`grant_type=fb_exchange_token`) إلا بسرّ **التطبيق الذي أصدره**.
فإن وُلّد التوكن من «SGN Sync» بينما السرّ المتوفر يخصّ «SGN Login» → `Error validating client secret`،
ويبقى التوكن قصير الأمد (ينتهي خلال ساعات).

**للحصول على توكن صفحة دائم (لا ينتهي):**
1. ولّد التوكن من تطبيق يملك سرّه عندنا (**SGN Login** في Graph API Explorer)، أو أحضر سرّ **SGN Sync**.
2. حوّله لتوكن مستخدم طويل الأمد (٦٠ يوماً) عبر `grant_type=fb_exchange_token`.
3. اسحب توكن الصفحة من `/me/accounts` — **هذا التوكن `expires_at = 0` أي دائم**.
4. تحقّق: `GET /debug_token?input_token={PAGE_TOKEN}&access_token={PAGE_TOKEN}`.

**بديل إنتاجي أفضل:** Meta Business Suite → Users → **System Users** → دور على الصفحة → Generate Token
(لا ينتهي أبداً، ولا يعتمد على حساب شخصي).

#### 🔍 مراقبة الصلاحية
`GET /api/health?sources=true` يرجّع:
| الحالة | المعنى |
|---|---|
| `ok` | سليم وأمامه > ٧ أيام |
| `expiring` | أمامه ≤ ٧ أيام → الحالة العامة `degraded` |
| `error` | منتهٍ/غير صالح → `degraded` |

> 🚨 **درس مستفاد:** `extractFacebook` كانت تبتلع استثناء Graph API بـ `console.log` وترجّع مصفوفة فاضية،
> فكانت المزامنة تُبلّغ «نجاح» مع `fetched=0 errors=0` لأشهر بينما التوكن ميت.
> **لا تبتلع أخطاء المصادر** — ارمِ الاستثناء ليظهر في `errors[]` و`success=false`.


## 📌 When You See "OP:..." or Similar Prefixes

The user may reference prior sessions. The `AGENTS.md` file is the authoritative source for project rules.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
