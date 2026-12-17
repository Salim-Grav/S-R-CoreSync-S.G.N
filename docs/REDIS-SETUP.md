# دليل تفعيل Redis (Upstash) على Vercel

لتفعيل Redis وضمان استقرار الـ Rate Limiting في الإنتاج، اتبع الخطوات التالية:

## 1. إنشاء قاعدة بيانات Redis
1. اذهب إلى [Upstash Console](https://console.upstash.com/).
2. أنشئ قاعدة بيانات جديدة (Redis).
3. اختر منطقة (Region) قريبة من خوادم Vercel (مثلاً `eu-central-1`).
4. بعد الإنشاء، انسخ `UPSTASH_REDIS_REST_URL` و `UPSTASH_REDIS_REST_TOKEN`.

## 2. إضافة المتغيرات إلى Vercel
1. اذهب إلى لوحة تحكم مشروعك على [Vercel Dashboard](https://vercel.com/).
2. انتقل إلى **Settings** → **Environment Variables**.
3. أضف المتغيرات التالية:
   - `UPSTASH_REDIS_REST_URL`: (القيمة التي نسختها)
   - `UPSTASH_REDIS_REST_TOKEN`: (القيمة التي نسختها)
4. اضغط **Save**.

## 3. إعادة النشر (Redeploy)
- بعد إضافة المتغيرات، يجب إعادة نشر المشروع (Redeploy) لكي يتمكن التطبيق من قراءة المتغيرات الجديدة.
- يمكنك القيام بذلك من **Deployments** → اختر آخر Deployment → **Redeploy**.

## 4. التحقق
- بعد اكتمال النشر، قم بتشغيل الأمر التالي محلياً (بعد تحديث `.env` بنفس القيم):
  ```bash
  npm run check:integrations
  ```
- يجب أن تظهر حالة Redis كـ `✅ OK`.
