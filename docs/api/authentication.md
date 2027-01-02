# المصادقة والصلاحيات (Authentication & RBAC)

توثيق شامل لنظام المصادقة وإدارة الصلاحيات في واجهة API الخاصة بمنصة SGN.

## نظرة عامة

يدعم النظام عدة طرق للمصادقة:
1. **NextAuth.js** — للجلسات على الويب (Google OAuth، Facebook OAuth، Azure AD، Apple، البريد الإلكتروني وكلمة السر)
2. **توكن الموبايل (HMAC)** — لتطبيق Expo React Native
3. **أسرار الإدارة (CRON_SECRET / SGN_ADMIN_SECRET)** — لنقاط النهاية المحمية cron والإدارة

## NextAuth.js (جلسات الويب)

### الإعداد

يتم تكوين المصادقة عبر `src/lib/auth.ts` باستخدام `authOptions` التي تُمرر إلى `getServerSession(authOptions)` في جميع API routes.

**ملاحظة هامة:** يجب دائمًا استخدام `getServerSession(authOptions)` وليس `getServerSession()` بدون خيارات.

### موفّري المصادقة المدعومون

| الموفر | متغير البيئة | ملاحظات |
|---------|--------------|---------|
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | يتطلب `prompt: consent` و`access_type: offline` |
| Facebook OAuth | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | نطاق الصلاحيات: `email public_profile` |
| Azure AD | `AZURE_AD_CLIENT_ID`, `AZURE_AD_CLIENT_SECRET`, `AZURE_AD_TENANT_ID` | |
| Apple | `APPLE_ID`, `APPLE_SECRET` | |
| البريد الإلكتروني وكلمة السر | `NEXTAUTH_SECRET` | تشفير كلمة السر عبر `bcryptjs` |

### سرّ الجلسة (NEXTAUTH_SECRET)

- لا يوجد سرّ افتراضي مكتوب في الكود.
- في الإنتاج: يجب ضبط `NEXTAUTH_SECRET` في Vercel → Settings → Environment Variables. إذا لم يُضبط، يفشل التطبيق صراحةً.
- في التطوير: يُشتق سرّ عشوائي لكل عملية تشغيل (تنتهي الجلسات عند إعادة التشغيل).

### استراتيجية الجلسة

تستخدم الاستراتيجية `jwt` — تُخزّن بيانات الجلسة في توكن JWT موقّع.

### بيانات الجلسة (Session)

تحتوي الجلسة على الحقول التالية:

| الحقل | النوع | الوصف |
|-------|-------|-------|
| `id` | string | معرف المستخدم |
| `email` | string | البريد الإلكتروني |
| `name` | string | الاسم الكامل |
| `role` | string | دور المستخدم (member, admin, إلخ) |
| `roleLevel` | number | مستوى الصلاحية (الافتراضي 3) |
| `departmentId` | string \| null | معرف القسم |
| `subRoleTitle` | string \| null | لقب الدور الفرعي |
| `isSystemOwner` | boolean | هل هو مالك النظام |
| `status` | string | حالة الحساب (active, suspended, pending) |
| `membershipType` | string | نوع العضوية (free_trial, supporter, vip_monthly, إلخ) |
| `freeUsesCount` | number | عدد الاستخدامات المجانية |
| `membershipExpiresAt` | string \| null | تاريخ انتهاء العضوية |
| `permissions` | object \| null | الصلاحيات التفصيلية |
| `provider` | string | موفر المصادقة المستخدم |

### الصلاحيات التفصيلية (Permissions)

تحتوي الكائن `permissions` على الحقول المنطقية التالية:

| الصلاحية | الوصف |
|-----------|-------|
| `canManageDepartmentMembers` | إدارة أعضاء القسم |
| `canCreateWorkPlans` | إنشاء خطط العمل |
| `canAssignTasks` | تعيين المهام |
| `canWriteContent` | كتابة المحتوى |
| `canApprovePublish` | الموافقة على النشر |
| `canViewReports` | عرض التقارير |
| `canManageMembershipCards` | إدارة البطاقات العضوية |

## توكن الموبايل (Mobile Token)

### التوقيع والتحقق

يتم استخدام `src/lib/mobile-token.ts` لتوقيع وتحقق توكنات تطبيق الموبايل (Expo React Native).

**صيغة التوكن:** `v1.<userId>.<expUnixSec>.<sig>`

حيث `sig = base64url(HMAC-SHA256("v1.<userId>.<expUnixSec>"))`

### السر المستخدم

يتم اختيار السر حسب الأولوية التالية:
1. `MOBILE_TOKEN_SECRET` (مفضل)
2. `NEXTAUTH_SECRET`
3. `SGN_ADMIN_SECRET`

إذا لم يُضبط أي سر، لا تُصدر أي توكن غير موقّع.

### مدة الصلاحية

الافتراضي: 30 يومًا (`30 * 24 * 60 * 60` ثانية).

### الدوال المتاحة

| الدالة | الوصف |
|--------|-------|
| `signMobileToken(userId, ttlSeconds)` | إصدار توكن موقّع لمستخدم |
| `verifyMobileToken(token)` | التحقق من صحة التوكن وإرجاع `userId` أو `null` |
| `signPdfDownloadToken(userId, memberId, ttlSeconds)` | توكن مؤقت لتنزيل PDF (60 ثانية افتراضياً) |
| `verifyPdfDownloadToken(token, expectedMemberId)` | التحقق من توكن تنزيل PDF |

### الاستخدام في API routes

```typescript
import { verifyMobileToken } from "@/lib/mobile-token";

const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
const userId = verifyMobileToken(token);
if (!userId) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
```

## أدوار المستخدمين (User Roles)

| الدور | الوصف | الصلاحيات |
|-------|-------|-----------|
| `PRESIDENT` | رئيس مجلس الإدارة | صلاحيات كاملة على جميع الموارد |
| `TECH_SUPERVISOR` | المشرف التقني | صلاحيات تقنية وإدارية واسعة |
| `DELEGATED_OWNER` | المالك المفوض | عبر `process.env.DELEGATED_OWNER_EMAIL` على السيرفر فقط |
| `admin` | مشرف | إدارة الأعضاء، المحتوى، الإعدادات |
| `member` | عضو | الوصول للموارد العامة والخاصة به |

### الحفاظ على الصلاحيات

يجب الحفاظ على الصلاحيات الكاملة لكل من:
- `PRESIDENT` و `TECH_SUPERVISOR` (`m.salim.aziz@gmail.com`)
- `DELEGATED_OWNER` (عبر `process.env.DELEGATED_OWNER_EMAIL` على السيرفر فقط)

## حماية نقاط النهاية (API Route Protection)

### نمط الحماية القياسي

```typescript
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // التحقق من الدور
  if (session.user.role !== "admin" && session.user.role !== "PRESIDENT") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  // معالجة الطلب...
}
```

### حماية المسارات الحساسة

أي تعديل يخص الأعضاء أو الأدوار أو الإعدادات يجب أن:
1. يُحمى على مستوى السيرفر (API Routes)
2. يُسجل تلقائياً في `AuditLog`

### نقاط النهاية التي تتطلب مصادقة

| المسار | الطريقة | المتطلب |
|--------|---------|----------|
| `/api/member/me` | GET | جلسة نشطة |
| `/api/member` | POST | جلسة نشطة أو توكن OTP |
| `/api/member/[id]` | GET/PATCH | جلسة نشطة (Admin أو صاحب الحساب) |
| `/api/members/*` | GET/POST/PATCH/DELETE | صلاحيات Admin أو أعلى |
| `/api/dashboard/*` | GET/POST | صلاحيات Admin أو أعلى |
| `/api/admin/*` | جميع الطرق | صلاحيات PRESIDENT أو TECH_SUPERVISOR |
| `/api/sync` | POST | `CRON_SECRET` أو `SGN_ADMIN_SECRET` |
| `/api/health` (تفاصيل) | GET | `CRON_SECRET` أو `SGN_ADMIN_SECRET` |

### نقاط النهاية العامة (بدون مصادقة)

| المسار | الطريقة |
|--------|---------|
| `/api/auth/login` | POST |
| `/api/auth/register` | POST |
| `/api/auth/forgot-password` | POST |
| `/api/auth/reset-password` | POST |
| `/api/auth/signup` | POST |
| `/api/auth/[...nextauth]` | GET/POST |
| `/api/news` | GET |
| `/api/health` (أساسي) | GET |
| `/api/member/count` | GET |
| `/api/member/stats` | GET |

## حدود المعدل (Rate Limiting)

### حدود تسجيل الدخول

| النقطة | الحد | النافذة |
|--------|------|--------|
| `/api/auth/login` | 8 محاولات | كل 10 دقائق لكل IP + بريد |
| `/api/member` | 5 طلبات | كل ساعة لكل عميل |
| `/api/news` | 120 طلب | كل دقيقة |

عند تجاوز الحد، تُعاد استجابة برمز `429` (Too Many Requests).

## سجلات التدقيق (AuditLog)

جميع العمليات الحساسة تُسجل تلقائياً في `AuditLog` بما في ذلك:
- تعديل بيانات الأعضاء
- تغيير الأدوار والصلاحيات
- تعديل الإعدادات
- عمليات الاستيراد والتصدير
- البث الجماعي (بريد إلكتروني / واتساب)

## أسرار البيئة المطلوبة (بدون كشف القيم)

| المتغير | الغرض | مكان الضبط |
|----------|-------|------------|
| `NEXTAUTH_SECRET` | توقيع جلسات NextAuth | Vercel → Environment Variables |
| `NEXTAUTH_URL` | عنوان التطبيق للمصادقة | `https://www.sy-nl.com` |
| `CRON_SECRET` | حماية نقاط النهاية المجدولة (`/api/sync`) | Vercel → Environment Variables |
| `SGN_ADMIN_SECRET` | حماية مسارات الإدارة (`/api/admin/*`) | Vercel → Environment Variables |
| `MOBILE_TOKEN_SECRET` | توقيع توكن الموبايل (HMAC) | Vercel → Environment Variables |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | مصادقة جوجل | Vercel → Environment Variables |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` | مصادقة فيسبوك | Vercel → Environment Variables |

**ملاحظة:** لا تُكشف أي قيم سرية في استجابات API أو السجلات العامة.

## العزل اللغوي (i18n) في المصادقة

جميع رسائل الأخطاء تُعاد بلغة الطلب المختارة عبر:
- كوكي `NEXT_LOCALE`
- معامل الاستعلام `locale`

الافتراضي هو العربية (`ar`).

## الروابط ذات الصلة

- [نظرة عامة على API](./README.md)
- [مرجع نقاط النهاية](./endpoints.md)
- [لوحة التحكم V2](https://www.sy-nl.com/dashboard/v2/organization)