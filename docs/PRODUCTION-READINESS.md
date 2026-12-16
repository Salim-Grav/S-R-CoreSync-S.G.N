# جاهزية إنتاج SGN

هذا الدليل يمنع نشر إعدادات ناقصة أو بناء يكتب في قاعدة الإنتاج.

## 1) متغيّرات Vercel الإلزامية

أضف القيم من لوحة Vercel فقط، ولا ترفع أي ملف `.env`:

| المتغيّر | القيمة المطلوبة |
|---|---|
| `NEXTAUTH_SECRET` | سرّ عشوائي، 32 حرفًا على الأقل |
| `ENCRYPTION_SECRET` | سرّ مستقل، 32 حرفًا على الأقل |
| `TURSO_DATABASE_URL` | عنوان Turso/libSQL |
| `TURSO_AUTH_TOKEN` | توكن Turso |
| `REDIS_URL` | عنوان Upstash HTTPS |
| `REDIS_TOKEN` | توكن Upstash REST |
| `CRON_SECRET` | سرّ Cron، 32 حرفًا على الأقل |
| `SGN_ADMIN_SECRET` | سرّ الإدارة، 32 حرفًا على الأقل |
| `MOBILE_TOKEN_SECRET` | سرّ توكن الموبايل، 32 حرفًا على الأقل |
| `NEXT_PUBLIC_APP_URL` | `https://sgn-drab.vercel.app` |
| `NEXTAUTH_URL` | `https://sgn-drab.vercel.app` |

متغيّرات موصى بها:

- `BLOB_READ_WRITE_TOKEN` لتخزين صور المزامنة في Vercel Blob.
- `GROQ_API_KEY` أو مفتاح مزود الذكاء الاصطناعي المستخدم.
- `JINA_API_KEY` و`QDRANT_URL` و`QDRANT_API_KEY` للبحث الدلالي.

يمكن استخدام أسماء Upstash البديلة:

- `UPSTASH_REDIS_REST_URL` بدل `REDIS_URL`.
- `UPSTASH_REDIS_REST_TOKEN` بدل `REDIS_TOKEN`.

## 2) التحقق المحلي

بعد ضبط المتغيّرات في الطرفية:

```bash
node scripts/verify-production-env.mjs
node --env-file=.env scripts/check-integrations.mjs redis
```

الفحص لا يطبع الأسرار، ولا يتصل بقاعدة البيانات، ولا يكتب فيها.

## 3) التحقق بعد النشر

```bash
curl -fsS https://sgn-drab.vercel.app/api/health
```

يجب أن يحتوي الرد على:

```json
{
  "rateLimit": { "store": "redis", "configured": true },
  "checks": { "redis": { "status": "ok" } }
}
```

أضيف workflow باسم **Production Readiness** يفحص ذلك يوميًا ويُفشل إذا رجع حدّ الطلبات إلى الذاكرة المحلية.

## 4) البناء والترحيل منفصلان

عملية `npm run build` أصبحت لا تكتب في قاعدة البيانات؛ تولّد Prisma Client وتبني Next.js فقط.

تطبيق الترحيلات يتم صراحةً:

```bash
npm run db:deploy
```

أو محليًا على قاعدة التطوير:

```bash
npm run db:deploy:local
```

لا تضف `db:deploy` إلى Build Command في Vercel.
