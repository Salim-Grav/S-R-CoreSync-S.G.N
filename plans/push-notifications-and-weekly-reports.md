# خطة هندسة وتصميم نظام الإشعارات الفورية والتقارير الأسبوعية التلقائية في منصة SGN

> **تاريخ التوثيق:** ٢٧ كانون الأول ٢٠٢٦  
> **حالة المخطط:** معتمد للتنفيذ في وضع الكود (Code Mode)  
> **الهدف الاستراتيجي:** تفعيل الإشعارات الفورية (Push & In-App Notifications) لمديري المكاتب والأعضاء عند ورود مهام جديدة، مقترحات عمل (Work Proposals)، أو طلبات تطوع، مع أتمتة التقارير الأسبوعية التلقائية (Automated Weekly Reports) وحفظها في قاعدة البيانات والربط مع نظام الجدولة عبر الـ Cron.

---

## 1. تحليل المتطلبات والأحداث المُفعّلة (Trigger Events)

لضمان وصول الإشعارات لمن يستحقها بدقة ودون إزعاج غير مبرر، تم تحديد الأحداث الأساسية التي تولد إشعارات فورية عبر الويب والتطبيق (Expo Push + In-App Database):

1. **إسناد مهمة جديدة لمكتب أو مسؤول (`Task Assigned`)**:
   - **الحدث:** عند إنشاء مهمة جديدة مرتبطة بخطة عمل أو مكتب تنظيمي وإسنادها لمسؤول أو وحدة.
   - **المستهدفون:** مدراء المكتب المعني (أو المسؤول المسند إليه المهمة).
   - **القناة:** إشعار قاعدة بيانات (`Notification`) + إشعار فوري عبر التطبيق (`PushToken`) + إشعار بريدي اختياري.

2. **تقديم مقترح عمل جديد (`Work Proposal Submitted`)**:
   - **الحدث:** قيام أحد المكاتب برفع مقترح عمل أو خطة جديدة للمراجعة.
   - **المستهدفون:** رئيس مجلس الإدارة (`PRESIDENT` / `m.salim.aziz@gmail.com`) والمشرف التقني.
   - **القناة:** لوحة التحكم V2 (`/dashboard/governance/proposals`) + إشعار فوري.

3. **تحديث حالة المقترح أو المهمة (`Proposal / Task Status Update`)**:
   - **الحدث:** اعتماد، طلب تعديل، أو رفض مقترح عمل أو خطة من رئيس المجلس.
   - **المستهدفون:** صاحب المقترح / مدير المكتب المُقدِّم.

4. **طلبات التطوع الجديدة (`Volunteer Requests`)**:
   - **الحدث:** تقديم طلب تطوع جديد يمر عبر دورة الاعتماد الثنائية (المكتب التقني ← مجلس الإدارة).
   - **المستهدفون:** مسؤولو المكتب التقني ومجلس الإدارة.

---

## 2. تصميم هيكلية قاعدة البيانات (Prisma Schema Additions)

لإيواء التقارير الأسبوعية وإدارة تفضيلات الإشعارات للمكاتب، سنقوم بإضافة النماذج التالية في [`prisma/schema.prisma`](prisma/schema.prisma):

```prisma
/// تقرير أسبوعي تلقائي يُولد لكل مكتب أو للنظام ككل عبر Cron
model WeeklyReport {
  id              String   @id @default(cuid())
  unitId          String?  @map("unit_id")       // معرّف المكتب التنظيمي (اختياري للتقارير العامة)
  title           String                           // عنوان التقرير (مثال: التقرير الأسبوعي لمكتب النشاطات - الأسبوع 52)
  summary         String                           // ملخص تنفيذي أو نص توليد ذكي (AI Summary)
  metricsJson     String   @default("{}")          // إحصائيات JSON (المهام المنجزة، المهام المتأخرة، عدد الأعضاء، المقترحات)
  status          String   @default("generated")   // generated | reviewed | sent
  generatedById   String?  @map("generated_by_id") // معرّف النظام أو المسؤول الذي أنشأه
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  unit            OrganizationalUnit? @relation(fields: [unitId], references: [id], onDelete: SetNull)

  @@index([unitId, createdAt])
  @@index([createdAt])
  @@map("weekly_reports")
}

/// جدول تفضيلات الإشعارات للمستخدمين (لمنع الإزعاج وتحديد القنوات)
model NotificationPreference {
  id              String   @id @default(cuid())
  userId          String   @unique @map("user_id")
  pushEnabled     Boolean  @default(true) @map("push_enabled")
  emailEnabled    Boolean  @default(false) @map("email_enabled")
  taskAlerts      Boolean  @default(true) @map("task_alerts")
  proposalAlerts  Boolean  @default(true) @map("proposal_alerts")
  reportAlerts    Boolean  @default(true) @map("report_alerts")
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@map("notification_preferences")
}
```

---

## 3. خطة العمل التفصيلية للتنفيذ البرمجي (Implementation Steps)

```mermaid
graph TD
    A[تعديل Prisma Schema وإضافة النماذج] --> B[تشغيل ترحيل SQL وPrisma Push]
    B --> C[تطوير دوال الإشعارات المتقدمة في src/lib/notifications/]
    C --> D[إنشاء واجهات API لإدارة الإشعارات والتقارير الأسبوعية]
    D --> E[بناء واجهة لوحة التحكم V2 للإشعارات والتقارير]
    E --> F[ربط مهمة Cron الأسبوعية لتوليد وإرسال التقارير تلقائياً]
    F --> G[التحقق من التوافق مع تطبيق الموبايل وi18n وRTL]
```

1. **الخطوة الأولى:** تحديث المخطط (`prisma/schema.prisma`) وإنشاء ملف الترحيل الخاص بـ SQL في `prisma/sql-migrations/`.
2. **الخطوة الثانية:** تطوير مكتبة الإشعارات `src/lib/notifications/service.ts` لدعم التوجيه للمكاتب (Office-targeted notifications).
3. **الخطوة الثالثة:** إنشاء مسار API خاص بالتقارير الأسبوعية `src/app/api/reports/weekly/route.ts` مع دعم التوليد الآلي عبر الذكاء الاصطناعي (Groq AI).
4. **الخطوة الرابعة:** تطوير واجهة لوحة التحكم في `src/app/[locale]/dashboard/notifications/` و `src/app/[locale]/dashboard/reports/weekly/`.
5. **الخطوة الخامسة:** تحديث الترجمات في `messages/{ar,en,nl}.json` و `mobile/i18n/{ar,en,nl}.json` لضمان Parity كاملة.

---

## 4. الفحص وضمان الجودة (Pre-Commit Checks)
- تشغيل `npm run build` للتأكد من خلو المشروع من أخطاء TypeScript.
- التحقق من تطبيق قواعد العزل اللغوي الصارم واتجاه RTL.
- التأكد من عدم كشف أي أسرار في المخرجات.
