# AGENTS.md — Project-wide rules for AI agents

> **Always read this file first** before making any changes.

---

## 1. Project Identity

| Field | Value |
|-------|-------|
| **Project Name** | `S-R-CoreSync-S.G.N` |
| **Tech Stack** | Next.js 16.5.3 + React + TypeScript + Tailwind CSS + LibSQL/Prisma + Docker (Coolify) |
| **Supported Locales** | `ar` (RTL default), `en`, `nl` |
| **Primary Commands** | |
| Typecheck | `npx tsc --noEmit` (أو `npm run typecheck`) |
| i18n Check | `npm run i18n:check` |
| Build | `npm run build` |
| Dev Server | `npm run dev` (Windows: `node "node_modules\next\dist\bin\next" dev -p 3000 --webpack`) |
| Deploy | `npm run ship -- "وصف التعديل"` |

**Project Description:** منصة الجالية السورية في هولندا (Syrian Community in the Netherlands) — منصة إخبارية وإدارية متكاملة مع لوحة تحكم V2، تطبيق موبايل (Expo React Native)، نظام مزامنة الأخبار من مصادر متعددة (sy-nl.org، YouTube، Facebook)، نظام أعضاء مجلس الإدارة، نظام العضوية المدفوعة، ونظام الذكاء الاصطناعي للدردشة والترجمة.

**Repository:** `https://github.com/Salim-Grav/S-R-CoreSync-S.G.N.git` (عام/Public)  
**Client URL:** `https://sgn-drab.vercel.app`  
**Mobile APK/IPA:** `cd mobile && npm run build:android`

---

## 2. Workflow / Anti-Scatter / Scope Lock

### Strict Scope & No Drift (قاعدة التركيز التام)
- نفّذ المهمة المطلوبة حرفياً كما هي دون زيادة أو نقصان أو تشتت نحو مهام جانبية.
- لا تعِد تنسيق أو تعديل أو حذف أي ملفات أو كود يعمل بالفعل خارج نطاق المهمة المطلوبة (Minimal Diff).
- إذا لاحظت شيئاً يستحق التحسين خارج النطاق الحالي، لا تعدّله تلقائياً؛ بل اكتفِ بذكره كاقتراح في قسم «اقتراحات مستقبلية» بعد انتهاء المهمة.

### SGN Workflow — من فكرة إلى نشر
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

### Language of Communication
لغة الحوار الأساسية هنا هي العربية (اللهجة السورية). كل الشرح والتعليمات والتواصل يكون بالعربي.

---

## 3. SSOT & Auto-Propagation (مصدر البيانات الواحد والانتشار التلقائي)

### Parity Rule (قاعدة التزامن الدائم بين الويب والموبايل)
أي ميزة أو تعديل في Backend / API / DB / صلاحيات / ترجمات يجب تنفيذه على الويب (`Next.js`) وتطبيق الموبايل (`Expo`) في نفس الجلسة وبالتوازي قبل اعتبار المهمة مكتملة أو تنفيذ `git commit`.

لا تُعتبر أي مهمة مكتملة إلا إذا تم تطبيق التغيير على:
- الويب: `src/` (Next.js + i18n + API routes)
- الموبايل: `mobile/` (Expo React Native + i18n + screens)
- i18n: `messages/{ar,en,nl}.json` AND `mobile/i18n/{ar,en,nl}.json`
- Prisma schema (إن وجد) → ملف SQL ترحيل في `prisma/sql-migrations/`

### i18n Rule
- **Web i18n** → `messages/{ar,en,nl}.json` (600+ keys, 40+ namespaces)
- **Mobile i18n** → `mobile/i18n/{ar,en,nl}.json` (60+ keys, 12 namespaces)
- **Shared keys** must exist in BOTH web and mobile i18n files.
- **New feature** → add i18n keys to web AND mobile message files.
- **API routes** → use `getApiMessage(locale, key)` from `@/lib/api-messages`.
- فحص i18n: `npm run i18n:check` (يمنع إضافة نصوص عربية جديدة — خط أساس + ratchet)

### Database SSOT
- Schema: `prisma/schema.prisma` (shared for all parts)
- Local: SQLite (`prisma/dev.db`)
- Production: Turso (libsql) — set `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`
- Sync: `prisma db push` بعد أي تعديل على المخطط (محلياً فقط)
- **ترحيلات SQL للإنتاج:** `npm run build` لا يكتب في قاعدة البيانات إطلاقاً؛ يولّد Prisma Client ثم يبني Next.js فقط. تطبيق الترحيلات والـseed يتم صراحةً عبر `npm run db:deploy` (أو `npm run db:deploy:local` محلياً)، ويشغّل `scripts/31-migrate.mjs` الذي يطبّق ملفات `prisma/sql-migrations/NNNN-*.sql` ويسجّلها في `_sgn_migrations`.
  - **أي تعديل على `prisma/schema.prisma` يجب أن يقابله ملف SQL جديد** في `prisma/sql-migrations/` وإلا لن يصل التغيير إلى الإنتاج.
  - الأوامر: `npm run db:migrate:sql -- --status` (عرض المطبَّق/المعلّق)، `-- --dry-run`، `-- --target=local|turso`.
  - الملفات تُنفَّذ داخل `batch` ذرّي؛ اجعلها idempotent (`IF NOT EXISTS`) حيث أمكن.
- **حالة الترحيل:** ✅ تمت مزامنة جميع 47 جدولاً إلى قاعدة Turso بنجاح.

---

## 4. Zero AI Clichés & Production Hardening

### Zero AI Clichés
لا تستخدم عبارات الذكاء الاصطناعي النمطية (مثل "Great", "Certainly", "Okay", "Sure") في الردود. كن مباشراً وتقنياً.

### Production Hardening
- **لا تكتب أي سرّ داخل الكود** (لا كقيمة افتراضية ولا fallback). أي سرّ يُضاف كمتغيّر بيئة فقط.
- **لا ترفع ملفات `.env` إلى Vercel:** ملف `.vercelignore` في جذر المشروع يستثني `.env` و`.env.*` (ما عدا `.env.example`). **لا تحذف هذا السطر ولا تعطّل الملف.**
- متغيّرات الإنتاج تُضبط **فقط** من لوحة Vercel (Settings → Environment Variables).
- للتشخيص: `vercel curl <url>` + `GET /api/health`.

### متغيّرات Vercel الإلزامية
| المتغيّر | لماذا إلزامي |
|----------|--------------|
| `NEXTAUTH_SECRET` | توقيع جلسات NextAuth. لا يوجد سرّ افتراضي في الكود. |
| `NEXTAUTH_URL` | `https://sgn-drab.vercel.app` |
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` | قاعدة الإنتاج. |
| `CRON_SECRET` | `/api/sync` للمهمة المجدولة. |
| `SGN_ADMIN_SECRET` | مسارات `/api/admin/*`. |
| `MOBILE_TOKEN_SECRET` | توقيع توكن الموبايل (HMAC). |
| `REDIS_URL` + `REDIS_TOKEN` | **إلزامي في الإنتاج** لحدّ الطلبات المشترك بين نسخ Vercel. |
| `GROQ_API_KEY` + `AI_PROVIDER=groq` | كل ميزات الذكاء الاصطناعي. |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` / `FACEBOOK_PAGE_ID` / `FACEBOOK_PAGE_TOKEN` | مزامنة فيسبوك. |
| `SMTP_*` | بريد إعادة تعيين كلمة السر. |
| `WHATSAPP_TOKEN` + `WHATSAPP_INSTANCE_ID` | إرسال رموز OTP. |

### جاهزية الإنتاج
`npm run check:prod` يتحقق من الأسرار الإلزامية وRedis دون كشف القيم. راجع `docs/PRODUCTION-READINESS.md`.

---

## 5. IP & Legal Shield

### العزل اللغوي الصارم والمطلق (ممنوع التعديل عليه نهائياً دون إذن مسبق)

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

### صفحات قانونية
- أُضيفت صفحتا `/[locale]/privacy` و`/[locale]/terms` (مفاتيح `legal` في web + mobile، مع روابط في الفوتر) — مطلوبتان لإتمام Branding ونشر تطبيق جوجل.

---

## 6. Performance Budgets

### Node.js Version
المشروع يتطلب **Node 22 LTS**. `.nvmrc` يحتوي `22`. على Windows (nvm-windows): `nvm use 22.22.3` (أو `nvm use 22`). **لا تستخدم** Node v27 alpha (موجود في `C:\Program Files\nodejs`) — يسبب فشل build. CI يستخدم Node 22 (`.github/workflows/ci.yml`).

### Windows Path Issue (`&` في المسار)
مسار المشروع يحتوي على الرمز `&` مما يسبب فشل `npm run dev` داخل `cmd`. استخدم بدلاً منه:
```bat
node "node_modules\next\dist\bin\next" dev -p 3000 --webpack
```
أو شغّل `scripts\windows\start-dev-environment.bat` / `restart-dev.bat`.

**`--webpack` إلزامي — لا تحذفه:** بدون `--webpack` يستخدم Next.js 16 **Turbopack**، واللي يفشل على Windows عندما يحتوي مسار المشروع على `&`.

### Build Checklist
1. `npm run build` — web app compiles (0 TypeScript errors, no production DB writes)
2. `cd mobile && npx tsc --noEmit` — mobile compiles (module-not-found for native libs OK)
3. `npm run i18n:check` — يمنع إضافة نصوص عربية جديدة (خط أساس + ratchet)
4. Verify new pages have nav links in `top-bar.tsx`, `site-header.tsx`, `footer`
5. `npm run audit:content -- --pages=2 --limit=100` — فحص قراءة فقط لجودة الترجمة والصور

### Ports
- Web dev = `:3000`
- Web prod (محلياً) = `:3000` (Docker = `:3001`)
- Mobile dev = `http://localhost:3000/api`

---

## 7. Accessibility

### RTL Consistency
يجب أن تدعم كل صفحة جديدة أو معدَّلة في لوحة التحكم اتجاه RTL بشكل سليم، وتستخدم خلفيات فاتحة مقروءة (`bg-white border border-slate-200 text-slate-900`) دون تجاوز العرض الأفقي (`overflow-x-hidden`).

### Hydration
`suppressHydrationWarning` + `mounted` state for client-only values (theme, etc.)

### Responsive
RTL-first for Arabic, LTR for English/Dutch

---

## 8. Security

### RBAC & Secrets Hygiene
- لا تحذف بيانات قائمة أو صفحات غير مطلوبة في المهمة.
- لا تضع أي بريد إلكتروني سري (`salim.grav` أو `salim.grave`) داخل الكود أو الواجهة أو الردود، ولا تطبع قيم `.env` أو المفاتيح السرية في المخرجات أو السجلات.
- حافظ على الصلاحيات الكاملة لكل من `PRESIDENT` و `TECH_SUPERVISOR` (`m.salim.aziz@gmail.com`) و `DELEGATED_OWNER` (عبر `process.env.DELEGATED_OWNER_EMAIL` على السيرفر فقط).
- أي تعديل يخص الأعضاء أو الأدوار أو الإعدادات يجب أن يُحمى على مستوى السيرفر (`API Routes`) ويُسجَّل تلقائياً في `AuditLog`.

### Auth Patterns
- **NextAuth:** `getServerSession(authOptions)` (NEVER `getServerSession()` without authOptions)
- **API i18n:** `tReq(req, key)` or `getApiMessage(locale, key, vars)` — NEVER hardcoded Arabic
- **Prisma v7:** `PrismaLibSql` constructor يأخذ `Config` مباشرة (ليس `Client`). `PrismaClient` لا ينفع كـ type — استخدم `InstanceType<typeof PrismaClient>`. import من `@prisma/client` وليس `.prisma/client`.

### AI Security
- نتائج الذكاء الاصطناعي **مقترح فقط** (`identity_review`/`AIActivity` بحالة `pending`) — لا حفظ ولا موافقة آلية؛ المراجعة بشرية في لوحة v2.
- **لا تبتلع أخطاء المصادر** — ارمِ الاستثناء ليظهر في `errors[]` و`success=false`.

---

## 9. Git Discipline

### Git Rule (مهم جداً)
كل تعديل للمشروع على الهارد ديسك لازم:
1. ✅ يترفع للمستودع العام الأساسي `https://github.com/Salim-Grav/S-R-CoreSync-S.G.N.git` (عام/Public)
   > 📌 **تحديث ١٠ كانون الأول ٢٠٢٦:** المستودع السابق `S-R-CoreSync/SR-SGN` ما عاد متاحاً (خاص والحساب مو عضو فيه).
   > أُعيد رفع المشروع بالكامل إلى `Salim-Grav/S-R-CoreSync-S.G.N` بتاريع نظيف (كوميت واحد) لأن تاريخ المستودع القديم كان يحتوي `.env` فمنع GitHub الرفع (secret scanning).
   > 📦 `Salim-Grav/SGN` بقي نسخة احتياطية مطابقة (نفس الكوميتات) — الأساسي هو `S-R-CoreSync-S.G.N`.
   > 🔑 **مطلوب بعد الرفع:** إضافة السرّ `CRON_SECRET` في GitHub → Settings → Secrets → Actions، وربط مشروع Vercel بالمستودع الجديد (Settings → Git).
   > 💾 التاريخ القديم محفوظ محلياً بفرع `legacy-history` (وريموت `legacy-origin`).
2. ✅ يتحدث رابط الزبون بعد الـ push: `https://sgn-drab.vercel.app`
3. ✅ `git add -A && git commit -m "وصف التعديل" && git push`

### Pre-Commit Safety
لا تنفذ `git commit` أو `git push` إلى `origin/main` إلا بعد تشغيل `npx tsc --noEmit` بنجاح وعرض ملخص التغييرات للموافقة عليها.

### Commit Message Format
استخدم تنسيق commit واضح، مثال: `docs: adopt universal AGENTS.md constitution and BACKLOG.md`

---

## 10. Definition of Done

لا تُعتبر أي مهمة مكتملة إلا إذا تم:
1. ✅ تطبيق التغيير على الويب (`src/`)، الموبايل (`mobile/`)، i18n (web + mobile)، وPrisma schema (إن وجد)
2. ✅ تشغيل `npx tsc --noEmit` بنجاح بدون أخطاء TypeScript
3. ✅ تشغيل `npm run i18n:check` بنجاح
4. ✅ تشغيل `npm run build` بنجاح (0 TypeScript errors, no production DB writes)
5. ✅ دفع التغييرات إلى فرع `main` على GitHub
6. ✅ التحقق من الرابط الحي على Vercel: `https://sgn-drab.vercel.app`
7. ✅ تقديم ملخص Walkthrough يشمل: ما تم إنجازه، قائمة الملفات المعدلة، كيفية الاختبار، نتيجة فحص الأخطاء

### Walkthrough Requirements (عند انتهاء كل مهمة)
عند الانتهاء من أي مهمة برمجية، قدم شرحاً واضحاً ومرتباً يشمل:
أ. ما الذي تم إنجازه بالضبط.
ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل.
ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2) مع ذكر الرابط المباشر للصفحة المعنية (مثل: `/dashboard/v2/organization`).
د. نتيجة فحص الأخطاء (`npx tsc --noEmit`).

### Completion Indicator
اختم كل مهمة مكتملة بإشارة واضحة في بداية قسم الختام:
`✅ تم إكمال المهمة بالكامل وجاهزة للاختبار`

### Future Suggestions & Next Task
بعد مؤشر الإتمام، قدم دائماً قسمين واضحين:
أ. **اقتراحات مستقبلية لتطوير المشروع:** (2–3 أفكار عملية)
ب. **المهمة التالية المقترحة:** (خطوة واحدة واضحة ومحددة)

---

## Critical Patterns (من AGENTS.md القديم)

- **Next.js 16**: `params` is `Promise` — must `await` in API routes and page components
- **Auth**: `getServerSession(authOptions)` (NEVER `getServerSession()` without authOptions)
- **API i18n**: `tReq(req, key)` or `getApiMessage(locale, key, vars)` — NEVER hardcoded Arabic
- **Hydration**: `suppressHydrationWarning` + `mounted` state for client-only values (theme, etc.)
- **Responsive**: RTL-first for Arabic, LTR for English/Dutch
- **AI Chatbot**: `POST /api/chat/ai` — uses Ollama (`qwen2.5:7b`, local); system prompt defines assistant as Syrian community expert; rate-limited (30 msg/min); saves to `ChatAISession` + `ChatAIMessage` tables
- **AI Switch (Gemini → Ollama / Anthropic)**: All AI features now default to **Ollama** (`qwen2.5:7b`) locally. In production, the system supports **Anthropic (Claude)** via Vercel AI Gateway or **OpenAI**. Configure via `AI_PROVIDER`, `ANTHROPIC_BASE_URL`, and `ANTHROPIC_CUSTOM_HEADERS`.
- **Ollama Models**: `ollama pull qwen2.5:7b` (~4.7GB, excellent Arabic) for text; `ollama pull llava:7b` (~4.5GB) for vision (ID extraction). Must be running (`ollama serve`) before using any AI features.
- **RAG (Retrieval Augmented Generation)**: `src/lib/ai/rag.ts` — extracts keywords from user question, searches News (Post), Events, and Volunteer tables; injects results into system prompt for fact-aware answers
- **Mobile Chat**: `mobile/app/(tabs)/messages.tsx` — 4th tab in mobile app; AI chat with suggested questions, message bubbles, typing indicator; uses `mobile/lib/chat.ts` API functions. **Direct Chat**: `mobile/app/direct-chat.tsx` — peer-to-peer messaging between members/service providers with **Push Notifications** via Expo.

---

## Sync System — جلب الأخبار (مهم جداً لا تحذف)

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

### ترجمة أخبار الجالية إلى `/en` و `/nl`
مصادر الجالية (`sy-nl.org` + `youtube` + `facebook-sgn`) صارت `translate: true` في `DEFAULT_SOURCES`، فتنتج المزامنة صفاً مستقلاً لكل لغة (نفس `sourceKey`) بدل الاعتماد على الصف العربي وحده.

---

## أعضاء مجلس الإدارة (24 عضو)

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

---

## Google OAuth (٢٠ تشرين الثاني ٢٠٢٦)
- المشروع القديم `367735251306` ما زال بلا صلاحية لنا؛ استُبدل بمشروع **`argon-tractor-497310-h8`** («My First Project»).
- Client ID الجديد: `773907384875-0r5bmct2c6je78gpqa1r6ee2sam2frfb.apps.googleusercontent.com` — والسرّ مخزّن **فقط** في `.env` ومتغيّرات Vercel (production + preview)، لا في الكود.
- مسارات مسموحة: `https://sgn-drab.vercel.app/api/auth/callback/google` و`http://localhost:3000/api/auth/callback/google`.
- شاشة الموافقة `External`، وحالة النشر **«In production» منذ ٢٠ تشرين الثاني ٢٠٢٦**.

---

## Facebook — معلومات مهمة
- **Page ID**: `943115162210802` (من `/me/accounts`)
- **التوكن**: موجود في `.env` كـ `FACEBOOK_PAGE_TOKEN` (مأخوذ من `/me/accounts` تجديد كل 60 يوم)
- إذا انتهى التوكن: استخدم `https://graph.facebook.com/v19.0/me/accounts?access_token={USER_TOKEN}` لاستخراج التوكن الجديد للصفحة
- صلاحية يحتاجها التوكن: `pages_read_engagement`

#### ⚠️ تطبيقان مختلفان (مصدر إرباك متكرر)
| التطبيق | App ID | الاستخدام |
|---|---|---|
| **SGN Login** | `1378735874184374` | تسجيل الدخول بفيسبوك (OAuth) — سرّه موجود في `.env` |
| **SGN Sync** | `987463880745316` | توكن قراءة منشورات الصفحة — **سرّه غير موجود عندنا** |

**القاعدة:** توكن فيسبوك لا يمكن تمديده (`grant_type=fb_exchange_token`) إلا بسرّ **التطبيق الذي أصدره**.

---

## Prisma v7 API Changes (مهم)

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

---

## Groq AI Provider
- **مجاني تماماً** — Llama 3.3 70B عبر API
- **30 RPM** (request per minute) — كافي للاستخدام العادي
- **تفعيل:** ضع `GROQ_API_KEY` في `.env` (احصل عليه من https://console.groq.com/keys)
- **الاستخدام:** `AI_PROVIDER=groq` في `.env` — يُكتشف تلقائياً قبل OpenAI
- **النموذج الافتراضي:** `qwen/qwen3.8-27b` (متاح فعلياً على الحساب؛ `llama-3.3-70b-versatile` يعطي 404 الآن)
- **ترجمة المزامنة فقط:** `SYNC_TRANSLATE_PROVIDER=groq` + `SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b` في `.env` وعلى Vercel.
- 🚨 **متغيران منفصلان، لا سطر واحد:** على Vercel يجب أن يكون `SYNC_TRANSLATE_PROVIDER=groq` متغيّراً و`SYNC_TRANSLATE_MODEL=openai/gpt-oss-20b` متغيّراً آخر (Production + Preview). بعد تعديل المتغيرات لازم Redeploy.

---

## Vision Provider (توصية الهوية في v2)
- الإنتاج يستخدم `GEMINI_API_KEY` + `GEMINI_VISION_MODEL=gemini-3.5-flash` على Vercel (Production + Preview، متغير عادي غير سري). بعد تغييره لازم Redeploy.
- `gemini-2.5-flash` و`gemini-2.5-pro` و`gemini-2.5-flash-lite` صارت **غير متاحة للمستخدمين الجدد** (404)؛ `gemini-3.8-flash` يعطي أحياناً 503/ضغطاً أو مهلة؛ `gemini-3.5-flash` هو المُجرَّب والشغّال حالياً.
- لا يوجد `OPENAI_API_KEY` ولا `ANTHROPIC_API_KEY` على Vercel، وGroq بلا موديل رؤية، وOllama غير متاح هناك — لذلك Gemini هو المزوّد الفعلي للرؤية.
- فحص سريع محمي بـ `CRON_SECRET`: `GET /api/ai/vision-check` (يُرجع `provider=gemini` عند النجاح)، و`GET /api/ai/vision-check?probe=1&model=gemini-3.5-flash` لتشخيص موديل واحد. السكربت: `node --env-file=.env scripts/check-vision-provider.mjs https://sgn-drab.vercel.app`.

---

## العضوية المدفوعة (١٣ كانون الأول ٢٠٢٦)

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

---

## Auto-update the Client URL
Before building the mobile app for production:
```bash
cd mobile && npm run set:prod
```
This changes `mobile/constants/config.ts` to use `https://sgn-drab.vercel.app`.
- `npm run set:dev` → switches back to `http://localhost:3000`
- The `build:android` / `build:ios` / `build:web` scripts run `set:prod` automatically.

---

## SHIP (النقل بلا تأخير)
- `npm run ship -- "وصف التعديل"` = فحوصات (i18n + typecheck + build) ← commit/push ← انتظار نجاح نشر Vercel ← فحص الرابط الحي.
- `npm run ship:fast -- "..."` يخطي الـ build المحلي (CI وVercel يبنيان).
- **مصدر البيانات واحد هو Turso**: `.env` المحلي فيه `USE_TURSO=1`، فيقرأ المطوّر ويكتب في نفس قاعدة الإنتاج. `src/lib/db.ts` يدعم هذا العلم صراحةً.
- `npm run data:push` ينسخ `dev.db` إلى Turso بـ **UPSERT بعد تأكيد**، و `--dry-run` للمعاينة. **ممنوع `scripts/copy-local-to-turso.ts`** لأنه يمسح الجداول (أُضيف حاجز `--force`).
- المزامنة تعمل كل **ساعة** (`sync.yml`) وأيضاً بعد كل CI ناجح (`workflow_run`).
- `/api/news` و `/api/health` يرجّعان `Cache-Control: no-store` حتى لا يظهر كاش قديم كأنه تأخير في النشر.

---

## When You See "OP:..." or Similar Prefixes
The user may reference prior sessions. The `AGENTS.md` file is the authoritative source for project rules.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
