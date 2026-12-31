# Delivery Walkthrough — تأمين لوحة التحكم V2 (Phase 1: RBAC موحد وحماية API)

## أ. ما الذي تم إنجازه بالضبط

تم تنفيذ مهمة "V2 Dashboard Final Audit Fix (Phase 1: Unified RBAC & API Protection)" والتي تشمل:

1. **إنشاء تخطيط مركزي (`layout.tsx`)** لجميع صفحات `/dashboard/v2/*` يطبق فحص RBAC موحد باستخدام `isAdmin(session.user.role, session.user.roleLevel)` من `@/lib/auth-helpers`. يتم توجيه غير المصادق عليهم إلى `/login`، وغير المصرح لهم إلى `/profile`.

2. **إزالة الفحص القديم** `session?.user?.role !== "admin"` من `page.tsx` حيث أصبح الفحص مركزياً على مستوى التخطيط (layout).

3. **تأمين `/api/organization/assignments`** بإضافة فحص `isAdmin(ctx.role, ctx.roleLevel)` على عمليات POST و PATCH و DELETE مع إرجاع 401 عند غياب الجلسة و 403 عند عدم كفاية الصلاحيات، مع الاحتفاظ بفحص `canManageUnit()` للصلاحية على مستوى الوحدة.

4. **تأمين `/api/members/export/route.ts`** و `/api/members/stats/route.ts` بتغيير استجابة عدم التفويض من 403 إلى 401 (لأنها تعني غياب الجلسة وليس نقص الصلاحية).

5. **تحديث `BACKLOG.md** بتسجيل المهمة رقم 17 كمكتملة.

6. **التحقق من عدم وجود أخطاء TypeScript** عبر `npm run typecheck` (نجح، exit code 0).

7. **التحقق من عدم وجود نصوص عربية مباشرة** عبر `npm run i18n:check` (نجح، لا توجد نصوص عربية جديدة).

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها

| الملف | النوع | سبب التعديل |
|-------|-------|-------------|
| `src/app/[locale]/dashboard/v2/layout.tsx` | جديد | تخطيط حماية مركزي لجميع صفحات V2 Dashboard مع فحص `isAdmin()` وتوجيه غير المصرح لهم |
| `src/app/[locale]/dashboard/v2/page.tsx` | تعديل | إزالة الفحص القديم `role !== "admin"` (كان في السطور 107-115) حيث أصبح الفحص على مستوى التخطيط |
| `src/app/api/organization/assignments/route.ts` | تعديل | إضافة `isAdmin()` كحارس لعمليات POST/PATCH/DELETE مع 401/403 و try/catch |
| `src/app/api/members/export/route.ts` | تعديل | تغيير استجابة عدم التفويض من 403 إلى 401 |
| `src/app/api/members/stats/route.ts` | تعديل | تغيير استجابة عدم التفويض من 403 إلى 401 |
| `BACKLOG.md` | تعديل | إضافة المهمة رقم 17 كمكتملة في جدول المهام المكتملة |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

### اختبار حماية الصفحات (Client-side RBAC)

1. افتح الرابط: `https://sgn-drab.vercel.app/ar/dashboard/v2`
2. إذا لم تكن مسجل دخول: يجب أن يتم توجيهك تلقائياً إلى `/login`
3. إذا كنت مسجل دخول ولكن دورك ليس `admin` أو `roleLevel > 1`: يجب أن يتم توجيهك إلى `/profile`
4. إذا كنت مسجل دخول بدور `admin` أو `roleLevel <= 1`: يجب أن تظهر لوحة التحكم V2 بشكل طبيعي

### اختبار حماية API (Server-side RBAC)

1. **GET /api/members/export** بدون جلسة: يجب أن يعيد `401` مع رسالة `api.unauthorized`
2. **GET /api/members/stats** بدون جلسة: يجب أن يعيد `401` مع رسالة `api.unauthorized`
3. **POST /api/organization/assignments** بدون جلسة: يجب أن يعيد `401`
4. **POST /api/organization/assignments** بجلسة غير Admin: يجب أن يعيد `403`
5. **PATCH /api/organization/assignments** بجلسة غير Admin: يجب أن يعيد `403`
6. **DELETE /api/organization/assignments** بجلسة غير Admin: يجب أن يعيد `403`

### 명령ات التحقق المحلية

```bash
# فحص TypeScript
npm run typecheck

# فحص i18n
npm run i18n:check

# بناء المشروع
npm run build
```

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

**النتيجة: نجح (exit code 0)** — لا توجد أخطاء TypeScript.

---

## ملخص التغييرات التقنية

### `layout.tsx` (جديد)
```typescript
"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "@/i18n/routing";
import { isAdmin } from "@/lib/auth-helpers";

export default function DashboardV2Layout({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated") {
            router.replace("/login");
            return;
        }
        if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
            router.replace("/profile");
            return;
        }
    }, [status, session, router]);

    if (status === "loading" || !session) {
        return (<div className="min-h-screen ...">...</div>);
    }

    if (!isAdmin(session.user.role, session.user.roleLevel)) {
        return null;
    }

    return <div className="min-h-screen bg-[#f6f7f4] dark:bg-[#07110b] transition-colors">{children}</div>;
}
```

### `page.tsx` (تعديل)
- تم إزالة الفحص القديم `session?.user?.role !== "admin"` الذي كان موجوداً في السطور 107-115.
- الصفحة تعتمد الآن على الحماية المركزية من `layout.tsx`.

### `organization/assignments/route.ts` (تعديل)
- تم إضافة `import { isAdmin } from "@/lib/auth-helpers"`.
- في `POST`: إضافة فحص `isAdmin(ctx.role, ctx.roleLevel)` يعيد 403 إذا لم يكن المستخدم Admin.
- في `PATCH`: إضافة فحص `isAdmin(ctx.role, ctx.roleLevel)` يعيد 403 إذا لم يكن المستخدم Admin.
- في `DELETE`: إضافة فحص `isAdmin(ctx.role, ctx.roleLevel)` يعيد 403 إذا لم يكن المستخدم Admin.
- جميع العمليات تحتوى على `try/catch` لمعالجة الأخطاء وتسجيل التدقيق (AuditLog).

### `members/export/route.ts` و `members/stats/route.ts` (تعديل)
- تم تغيير `status: 403` إلى `status: 401` في استجابة عدم التفويض، لأن غياب الجلسة يعني عدم المصادقة (Unauthorized) وليس عدم التفويض (Forbidden).

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع

1. إضافة حماية مماثلة على مستوى التخطيط لبقية أقسام لوحة التحكم V2 (مثل `/dashboard/v2/members/*` و `/dashboard/v2/organization/*`) باستخدام نفس نمط `layout.tsx`.
2. إضافة اختبارات تلقائية (E2E) لتدفق المصادقة والصلاحيات على صفحات V2 Dashboard باستخدام Playwright.
3. إضافة سجل تدقيق (AuditLog) لمحاولات الوصول غير المصرح بها إلى صفحات V2 Dashboard لمراقبة الاختراقات المحتملة.

## المهمة التالية المقترحة

دفع التعديلات إلى فرع `main` على GitHub باستخدام الأمر `git add -A && git commit -m "fix: secure V2 dashboard with unified RBAC and API protection" && git push origin main`، ثم التحقق من النشر على الرابط الحي `https://sgn-drab.vercel.app`.