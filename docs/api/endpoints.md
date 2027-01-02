# مرجع نقاط النهاية (Endpoints Reference)

قائمة شاملة بنقاط نهاية واجهة API الخاصة بمنصة SGN، منظمة حسب الفئة.

## المصادقة (Authentication)

### POST `/api/auth/login`
تسجيل دخول المستخدم وإرجاع توكن للموبايل.

**جسم الطلب:**
```json
{
  "email": "string (required)",
  "password": "string (required)"
}
```

**الاستجابة الناجحة (200):**
```json
{
  "user": {
    "id": "string",
    "name": "string",
    "email": "string",
    "role": "string",
    "roleLevel": 3,
    "departmentId": "string | null",
    "subRoleTitle": "string | null",
    "isSystemOwner": false,
    "status": "active",
    "membershipType": "free_trial",
    "freeUsesCount": 0,
    "membershipExpiresAt": "string | null",
    "permissions": null
  },
  "token": "string (HMAC signed mobile token)"
}
```

**الأخطاء المحتملة:** `400` (بيانات ناقصة)، `401` (بيانات دخول غير صحيحة)، `403` (الحساب غير نشط)، `429` (تجاوز حد المعدل — 8 محاولات كل 10 دقائق).

---

### POST `/api/auth/register`
تسجيل مستخدم جديد.

**الأخطاء المحتملة:** `400` (بيانات ناقصة)، `409` (بريد إلكتروني مسجل مسبقاً)، `500` (خطأ داخلي).

---

### POST `/api/auth/forgot-password`
طلب إعادة تعيين كلمة السر.

**الأخطاء المحتملة:** `400` (بريد غير صحيح)، `500` (خطأ داخلي).

---

### POST `/api/auth/reset-password`
إعادة تعيين كلمة السر باستخدام توكن التحقق.

**الأخطاء المحتملة:** `400` (توكن غير صالح أو منتهي)، `500` (خطأ داخلي).

---

### POST `/api/auth/signup`
تسجيل حساب جديد (بديل لـ register).

---

### GET/POST `/api/auth/[...nextauth]`
نقطة نهاية NextAuth للتعامل مع جلسات المصادقة (Google OAuth، Facebook OAuth، البريد الإلكتروني).

---

## الأعضاء (Members)

### GET `/api/member/me`
جلب بيانات العضو الحالي المسجل دخول.

**المتطلبات:** مصادقة مطلوبة (جلسة نشطة).

**الاستجابة الناجحة (200):** بيانات العضو بما في ذلك الاسم، البريد، الهاتف، الحالة، نوع العضوية.

---

### POST `/api/member`
تقديم طلب انضمام جديد كعضو في الجالية.

**جسم الطلب:**
```json
{
  "nameAr": "string (required)",
  "nameNl": "string (required)",
  "birthYear": "number (required, 1900-current)",
  "gender": "string (required)",
  "originCity": "string (required)",
  "whatsapp": "string (required)",
  "email": "string (optional)",
  "nlProvincie": "string (required)",
  "nlCity": "string (required)",
  "expNl": "string (optional)",
  "expOutside": "string (optional)",
  "educationLevel": "string (optional)",
  "profession": "string (optional)",
  "skills": "string (optional)",
  "maritalStatus": "string (optional)",
  "agreed": "boolean (optional)",
  "recaptchaToken": "string (optional, if reCAPTCHA configured)",
  "verificationToken": "string (optional, OTP token)"
}
```

**الاستجابة الناجحة (200):**
```json
{
  "message": "تم التسجيل بنجاح",
  "id": "string (member ID)"
}
```

**الأخطاء المحتملة:** `400` (بيانات ناقصة أو غير صحيحة)، `403` (تحقق OTP مطلوب)، `409` (بريد إلكتروني مسجل مسبقاً)، `429` (طلب مكرر خلال 24 ساعة أو تجاوز حد المعدل — 5 طلبات كل ساعة)، `500` (خطأ داخلي).

**ملاحظات:** يتطلب reCAPTCHA إذا كان مضبوطاً. يتطلب توكن OTP للتحقق من ملكية البريد أو الهاتف ما لم تكن هناك جلسة موثقة.

---

### GET `/api/member/[id]`
جلب بيانات عضو معين بالمعرف.

**المتطلبات:** مصادقة مطلوبة.

---

### PATCH `/api/member/[id]`
تعديل بيانات عضو.

**المتطلبات:** مصادقة مطلوبة (Admin أو صاحب الحساب).

**جسم الطلب:** الحقول القابلة للتعديل تشمل `plan` و`membershipExpiresAt` للعضوية المدفوعة.

---

### GET `/api/member/count`
جلب عدد الأعضاء الإجمالي.

---

### GET `/api/member/stats`
إحصائيات الأعضاء.

---

### GET `/api/member/recommendations`
توصيات للأعضاء بناءً على الملف الشخصي.

---

### GET/POST `/api/member/avatar`
إدارة صورة الملف الشخصي للعضو.

---

### GET/POST/DELETE `/api/member/vault`
إدارة خزنة العضو (ملفات خاصة).

### GET/DELETE `/api/member/vault/[id]`
جلب أو حذف ملف معين من الخزنة.

### POST `/api/member/vault/[id]/file`
رفع ملف إلى الخزنة.

### GET `/api/member/vault/[id]/file`
تحميل ملف من الخزنة.

---

### GET `/api/members`
قائمة جميع الأعضاء مع دعم التصفية والترقيم.

**معاملات الاستعلام:** `page`, `limit`, `search`, `role`, `status`, `city`, `province`.

---

### GET `/api/members/[id]`
جلب بيانات عضو معين من قائمة الأعضاء.

---

### GET `/api/members/[id]/pdf`
توليد بطاقة هوية العضو كملف PDF.

---

### GET `/api/members/activity`
نشاط الأعضاء الأخير.

---

### POST `/api/members/batch`
عمليات مجمعة على الأعضاء (تعديل متعدد، حذف متعدد، إلخ).

**المتطلبات:** صلاحيات Admin أو أعلى.

---

### GET `/api/members/directory`
دليل الأعضاء العام.

---

### POST `/api/members/email-broadcast`
إرسال بريد جماعي للأعضاء.

**المتطلبات:** صلاحيات Admin أو أعلى. يُسجل في `AuditLog`.

---

### GET/POST `/api/members/export`
تصدير بيانات الأعضاء.

### GET `/api/members/export-csv`
تصدير بيانات الأعضاء كملف CSV.

---

### GET/POST `/api/members/id-card`
إدارة بطاقات هوية الأعضاء.

### GET `/api/members/id-card/verify`
التحقق من صحة بطاقة هوية عضو.

---

### POST `/api/members/import`
استيراد أعضاء من ملف خارجي.

**المتطلبات:** صلاحيات Admin أو أعلى. يُسجل في `AuditLog`.

---

### GET/POST `/api/members/services`
إدارة خدمات الأعضاء (العروض والخدمات التي يقدمها الأعضاء).

### GET/POST `/api/members/services/[id]/reviews`
إدارة التقييمات على خدمة عضو معين.

---

### GET `/api/members/stats`
إحصائيات شاملة عن الأعضاء.

---

### POST `/api/members/whatsapp-broadcast`
إرسال رسائل واتساب جماعية للأعضاء.

**المتطلبات:** صلاحيات Admin أو أعلى. يُسجل في `AuditLog`.

---

## الأخبار (News)

### GET `/api/news`
جلب قائمة الأخبار مع دعم التصفية والترقيم.

**معاملات الاستعلام:**
- `category`: تصنيف الأخبار
- `newsCategory`: فئة الأخبار
- `slug`: معرف الأخبار (لجلب مقال واحد)
- `featured`: الأخبار المثبتة فقط (`true`)
- `limit`: عدد النتائج (الافتراضي 20، الحد الأقصى 100)
- `offset`: نقطة البداية للترقيم
- `search`: بحث في العناوين والمقتطفات
- `video`: فيديوهات فقط (`true`)
- `locale`: اللغة (`ar`, `en`, `nl`، الافتراضي `ar`)
- `fallbackTitles`: استخدام عناوين مترجمة للأقسام غير العربية (`true`)

**الاستجابة الناجحة (200):**
```json
{
  "posts": [
    {
      "id": "string",
      "title": "string",
      "slug": "string",
      "excerpt": "string | null",
      "summary": "string | null",
      "image": "string | null",
      "videoId": "string | null",
      "category": "string",
      "tags": "string[] | null",
      "source": "string",
      "featured": false,
      "newsCategory": "string | null",
      "isPinned": false,
      "sourceLabel": "string",
      "views": 0,
      "published": true,
      "locale": "ar",
      "createdAt": "string",
      "updatedAt": "string",
      "author": { "name": "string | null" }
    }
  ],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

**الأخطاء المحتملة:** `404` (المقال غير موجود عند استخدام `slug`)، `500` (خطأ داخلي).

**ملاحظات:** يُعاد رأس `Cache-Control: no-store` لضمان عدم عرض بيانات قديمة. العزل اللغوي مفعل — لا يُسلّم مقال عربي لطلب قسم إنجليزي أو هولندي.

---

### GET `/api/news/[slug]`
جلب مقال واحد بالمعرف الفريد (slug) مع المحتوى الكامل.

---

## مجلس الإدارة (Board)

### GET `/api/board`
قائمة أعضاء مجلس الإدارة (24 عضو).

---

### GET `/api/board/[id]`
بيانات عضو مجلس إدارة معين.

---

### POST `/api/board/[id]/invite`
دعوة عضو جديد لمجلس الإدارة.

**المتطلبات:** صلاحيات PRESIDENT أو TECH_SUPERVISOR.

---

### POST `/api/board/align`
مزامنة بيانات مجلس الإدارة.

---

### POST `/api/board/upload`
رفع صور أعضاء مجلس الإدارة.

---

## التبرعات (Donations)

### GET `/api/donate`
صفحة التبرع ومعلومات الباقات.

---

### GET `/api/donations`
قائمة التبرعات.

---

### GET `/api/donations/[id]`
تفاصيل تبرع معين.

---

### PATCH `/api/donations/[id]`
تعديل تبرع.

**المتطلبات:** صلاحيات Admin.

---

### GET `/api/donations/export`
تصدير التبرعات.

---

### GET `/api/donations/stats`
إحصائيات التبرعات.

---

## الفعاليات (Events)

### GET `/api/events`
قائمة الفعاليات.

---

### POST `/api/events/register`
التسجيل في فعالية.

---

## الدردشة والذكاء الاصطناعي (Chat & AI)

### POST `/api/chat/ai`
إرسال رسالة إلى مساعد الذكاء الاصطناعي والحصول على رد.

**جسم الطلب:**
```json
{
  "message": "string (required)",
  "sessionId": "string (optional)"
}
```

**الاستجابة الناجحة (200):**
```json
{
  "response": "string",
  "sessionId": "string"
}
```

**المتطلبات:** مصادقة مطلوبة. معدل محدود (30 رسالة في الدقيقة).

---

### POST `/api/chat/ai/stream`
تدفق رد الذكاء الاصطناعي في الوقت الفعلي (SSE).

---

### POST `/api/chat/analyze-letter`
تحليل رسالة رسمية (brief scanner) باستخدام الذكاء الاصطناعي.

---

### POST `/api/chat/messages`
جلب رسائل الدردشة.

---

### POST `/api/chat/send`
إرسال رسالة دردشة.

---

### POST `/api/chat/summarize`
تلخيص نص طويل باستخدام الذكاء الاصطناعي.

---

### POST `/api/chat/translate`
ترجمة نص باستخدام الذكاء الاصطناعي.

---

### POST `/api/ai/content-draft`
توليد مسودة محتوى إخباري.

---

### POST `/api/ai/identity-review`
مراجعة هوية (توصية الهوية في v2) — النتيجة مقترحة فقط، المراجعة بشرية.

---

### POST `/api/ai/inbox-review`
مراجعة صندوق الوارد.

---

### POST `/api/ai/news`
توليد أو تلخيص خبر إخباري.

---

### POST `/api/ai/scan-letter`
مسح رسالة رسمية واستخراج المعلومات.

---

### POST `/api/ai/sentiment`
تحليل المشاعر لنص.

---

### POST `/api/ai/suggest`
اقتراحات ذكية.

---

### POST `/api/ai/suggest-permissions`
اقتراح صلاحيات لمستخدم.

---

### POST `/api/ai/translate-post`
ترجمة منشور إخباري.

---

### GET `/api/ai/vision-check`
فحص مزود الرؤية (Gemini) — محمي بـ `CRON_SECRET`.

---

## المزامنة (Sync)

### POST `/api/sync`
تشغيل مزامنة الأخبار من المصادر الخارجية (sy-nl.org، YouTube، Facebook).

**المتطلبات:** مصادقة Admin + `CRON_SECRET` أو `SGN_ADMIN_SECRET`.

---

### GET `/api/sync`
حالة المزامنة الأخيرة.

---

## الصحة والمراقبة (Health & Monitoring)

### GET `/api/health`
فحص صحة النظام (قاعدة البيانات، Redis، توكن فيسبوك، الميزات الاختيارية).

**معاملات الاستعلام:** `sources=true` (لفحص توكن فيسبوك)، `details=true` (لتفاصيل إضافية).

**الرؤوس المطلوبة:** `X-Cron-Secret` أو `Authorization: Bearer <secret>` لعرض التفاصيل الداخلية.

---

### GET `/api/health` (HEAD)
فحص سريع للصحة (بدون جسم استجابة).

---

### GET `/api/sla-monitor`
مراقبة مستوى الخدمة (SLA).

---

## لوحة التحكم V2 (Dashboard V2)

### GET `/api/dashboard/stats`
إحصائيات عامة للوحة التحكم.

---

### GET `/api/dashboard/member-stats`
إحصائيات الأعضاء للوحة التحكم.

---

### GET `/api/dashboard/activity-feed`
تغذية النشاط الأخير.

---

### GET `/api/dashboard/ai-briefing`
ملخص ذكي للوحة التحكم.

---

### GET `/api/dashboard/pending-alerts`
التنبيهات المعلقة.

---

### GET `/api/dashboard/mobile`
بيانات خاصة بتطبيق الموبايل للوحة التحكم.

---

### POST `/api/dashboard/ai/ops`
عمليات الذكاء الاصطناعي للوحة التحكم.

---

## البطاقات العضوية (Membership Cards)

### GET `/api/membership-cards`
قائمة البطاقات العضوية.

---

### GET `/api/membership-cards/qr`
توليد رمز QR لبطاقة العضوية.

---

### GET `/api/membership-cards/verify`
التحقق من صحة بطاقة عضوية.

---

### GET `/api/membership-cards/partner-access`
وصول الشركاء لبطاقات العضوية.

---

## الإدارة (Admin)

### GET/POST `/api/admin/feature-flags`
إدارة الميزات التجريبية (Feature Flags).

---

### POST `/api/admin/fix-turso-images`
إصلاح صور قاعدة بيانات Turso.

---

### POST `/api/admin/membership-cards`
إدارة البطاقات العضوية من الإدارة.

---

### POST `/api/admin/sync-local-to-turso`
مزامنة قاعدة البيانات المحلية إلى Turso.

---

### POST `/api/admin/sync-schema`
مزامنة مخطط قاعدة البيانات.

---

### GET/POST `/api/admin/vault`
إدارة الخزنة من الإدارة.

### GET/DELETE `/api/admin/vault/[id]`
إدارة ملف معين في الخزنة من الإدارة.

### POST `/api/admin/vault/[id]/file`
إدارة ملف في الخزنة من الإدارة.

---

## الوسائط (Media)

### GET/POST `/api/media`
إدارة الملفات الوسائطية.

---

### GET `/api/image-proxy`
بروكسي للصور (لتخفي مصدر الصورة أو تحسين التحميل).

---

## الاتصالات (Contact)

### GET/POST `/api/contact`
إدارة رسائل الاتصال.

---

### POST `/api/contact/submit`
إرسال رسالة اتصال جديدة.

---

## الإشعارات (Notifications)

### GET `/api/notifications`
قائمة الإشعارات.

---

### POST `/api/mobile/notifications/register`
تسجيل جهاز للم_push notifications (تطبيق الموبايل).

---

## الموبايل (Mobile)

### GET `/api/mobile/news`
الأخبار لتطبيق الموبايل.

---

### GET `/api/mobile/favorites`
المفضلة للمستخدم في تطبيق الموبايل.

---

### GET `/api/mobile/translations`
الترجمات لتطبيق الموبايل.

---

## المصادر الأخرى (Other Resources)

| الفئة | المسار | الوصف |
|-------|--------|-------|
| الإعلانات | `/api/ads` | إدارة الإعلانات |
| النقر على الإعلانات | `/api/ads/click` | تسجيل نقر على إعلان |
| bazaar | `/api/bazaar` | سوق الجالية |
| breaking-ticker | `/api/breaking-ticker` | شريط الأخبار العاجلة |
| collective-deals | `/api/collective-deals` | صفقات جماعية |
| comments | `/api/comments` | التعليقات على المنشورات |
| courses | `/api/courses` | الدورات التعليمية |
| departments | `/api/departments` | الأقسام الإدارية |
| documents | `/api/documents` | المستندات |
| emergency | `/api/emergency` | حالات الطوارئ |
| feature-flags | `/api/feature-flags` | الميزات التجريبية |
| gemini | `/api/gemini/extract-id` | استخراج بطاقة الهوية باستخدام Gemini |
| gemini | `/api/gemini/polish-text` | تحسين النص باستخدام Gemini |
| inburgering | `/api/inburgering/quiz` | اختبار الاندماج الهولندي |
| invitations | `/api/invitations` | الدعوات |
| jobs | `/api/jobs` | فرص العمل |
| landing | `/api/landing` | صفحة الهبوط |
| live-streams | `/api/live-streams` | البث المباشر |
| marketplace | `/api/marketplace` | السوق |
| nda | `/api/nda` | اتفاقيات عدم الإفصاح |
| organization | `/api/organization` | بيانات المنظمة |
| otp | `/api/otp` | التحقق بكلمة مرور لمرة واحدة |
| pages | `/api/pages` | الصفحات الثابتة |
| partner-organizations | `/api/partner-organizations` | المنظمات الشريكة |
| partners | `/api/partners` | الشركاء |
| payments | `/api/payments` | المدفوعات |
| prayers | `/api/prayers` | أوقات الصلاة |
| proposals | `/api/proposals` | المقترحات |
| public | `/api/public` | البيانات العامة |
| regulations | `/api/regulations` | اللوائح والقوانين |
| reports | `/api/reports` | التقارير |
| roles | `/api/roles` | الأدوار والصلاحيات |
| settings | `/api/settings` | الإعدادات |
| social-posts | `/api/social-posts` | منشورات وسائل التواصل الاجتماعي |
| stats | `/api/stats` | الإحصائيات العامة |
| subscribe | `/api/subscribe` | الاشتراك في النشرات البريدية |
| suppliers | `/api/suppliers` | الموردون |
| surveys | `/api/surveys` | الاستبيانات |
| tasks | `/api/tasks` | المهام |
| upload | `/api/upload` | رفع الملفات |
| uploads | `/api/uploads` | إدارة الملفات المرفوعة |
| user | `/api/user` | بيانات المستخدم |
| users | `/api/users` | قائمة المستخدمين |
| volunteer | `/api/volunteer` | العمل التطوعي |
| volunteer-requests | `/api/volunteer-requests` | طلبات التطوع |
| work-plans | `/api/work-plans` | خطط العمل |

---

## الروابط ذات الصلة

- [نظرة عامة على API](./README.md)
- [المصادقة والصلاحيات](./authentication.md)
- [لوحة التحكم V2](https://www.sy-nl.com/dashboard/v2/organization)