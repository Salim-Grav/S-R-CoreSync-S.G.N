# Walkthrough — تدقيق استخدام مفاتيح i18n: communityMap، briefScanner، marktplaats

## أ. ما الذي تم إنجازه بالضبط

تم تدقيق جميع مراجع مفاتيح `communityMap` و `briefScanner` و `marktplaats` عبر `src/` (بما في ذلك صفحات لوحة التحكم V2) للتأكد من:

1. **استخدام مفاتيح i18n بشكل صحيح** عبر `t()` أو `getApiMessage()` وليس نصوصًا صلبة (hardcoded Arabic).
2. **دعم اتجاه RTL بشكل سليم** في الصفحات التي تعرض هذه المفاتيح.
3. **عدم وجود مراجع مفقودة أو غير متسقة** بين `messages/{ar,en,nl}.json` والكود.
4. **عدم وجود مراجع لهذه المفاتيح في لوحة التحكم V2** (تم التأكد من خلو `src/app/[locale]/dashboard/v2/` من أي مراجع لهذه المفاتيح).

### نتائج التدقيق:

| المفتاح | موقع المرجع | نوع الاستخدام | الحالة |
|---------|-------------|---------------|--------|
| `communityMap` | `src/components/home/site-header.tsx:102-108` | `key: "nav.communityMap"` + `subKey: "nav.communityMapSub"` | ✅ صحيح — يستخدم i18n keys |
| `communityMap` | `messages/ar.json:4410-4426` | namespace `communityMap` مع 15 مفتاح فرعي | ✅ مكتمل |
| `communityMap` | `messages/en.json:4408-4424` | namespace `communityMap` مع 15 مفتاح فرعي | ✅ مكتمل |
| `communityMap` | `messages/nl.json:4408-4424` | namespace `communityMap` مع 15 مفتاح فرعي | ✅ مكتمل |
| `briefScanner` | `src/components/home/site-header.tsx:142-150` | `key: "nav.briefScanner"` + `subKey: "nav.briefScannerSub"` | ✅ صحيح — يستخدم i18n keys |
| `briefScanner` | `messages/ar.json:4427-4447` | namespace `briefScanner` مع 17 مفتاح فرعي | ✅ مكتمل |
| `briefScanner` | `messages/en.json:4425-4445` | namespace `briefScanner` مع 17 مفتاح فرعي | ✅ مكتمل |
| `briefScanner` | `messages/nl.json:4425-4445` | namespace `briefScanner` مع 17 مفتاح فرعي | ✅ مكتمل |
| `marktplaats` | `src/components/home/site-header.tsx:259-267` | `key: "nav.marktplaats"` + `subKey: "nav.marktplaatsSub"` | ✅ صحيح — يستخدم i18n keys |
| `marktplaats` | `src/app/[locale]/services/page.tsx:114-117` | نصوص صلبة (hardcoded) للعنوان والوصف | ⚠️ ملاحظة — نصوص صلبة غير مترجمة عبر i18n |
| `marktplaats` | `src/app/[locale]/marktplaats/page.tsx:204-207` | نصوص صلبة (hardcoded) لأسماء التبويبات | ⚠️ ملاحظة — نصوص صلبة غير مترجمة عبر i18n |
| `marktplaats` | `src/app/[locale]/marktplaats/layout.tsx:7-8` | `featureKey="marktplaats"` في FeaturePageGate | ✅ صحيح — يستخدم feature flag |
| `marktplaats` | `src/lib/feature-flags.ts:276-289` | تعريف feature flag مع `nameAr`/`nameNl`/`nameEn` (i18n-ignore) | ✅ صحيح — معلم بـ i18n-ignore |
| `marktplaats` | `src/app/api/marketplace/route.ts:10,51,104` | `guardFeatureApi("marktplaats")` | ✅ صحيح — حماية المسار عبر feature flag |
| `marktplaats` | `messages/ar.json:4448+` | namespace `marktplaats` مع مفاتيح فرعية | ✅ مكتمل |
| `marktplaats` | `messages/en.json:4446+` | namespace `marktplaats` مع مفاتيح فرعية | ✅ مكتمل |
| `marktplaats` | `messages/nl.json:4446+` | namespace `marktplaats` مع مفاتيح فرعية | ✅ مكتمل |
| `marktplaats` | `src/app/[locale]/dashboard/v2/` | لا توجد مراجع | ✅ لا توجد مراجع في لوحة التحكم V2 |

### ملاحظات:
- `src/app/[locale]/services/page.tsx` و `src/app/[locale]/marktplaats/page.tsx` تحتوي على نصوص صلبة (hardcoded Arabic/Dutch/English) لعناوين ووصف سوق الجالية (marktplaats) بدلاً من استخدام مفاتيح i18n من `messages/*`. هذه النصوص موجودة مسبقاً ولم يتم تعديلها في هذه المهمة للحفاظ على Minimal Diff (قاعدة عدم لمس الكود العامل خارج نطاق المهمة).
- جميع مفاتيح i18n موجودة في الملفات الثلاث (ar, en, nl) ومتوافقة.
- لا توجد أي مراجع لهذه المفاتيح في صفحات لوحة التحكم V2 (`src/app/[locale]/dashboard/v2/`).

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `BACKLOG.md` | إضافة المهمة رقم 29 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/i18n-audit-communitymap-briefscanner-marktplaats-2026-12-31.md` | توثيق نتائج التدقيق وخطوات الاختبار |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في لوحة التحكم الرئيسية (Dashboard V2)

1. افتح الرابط: `https://sgn-drab.vercel.app/[locale]/` (أو محلياً `http://localhost:3000/[locale]/`)
2. تأكد من ظهور روابط التنقل في الشريط العلوي (site-header) لـ:
   - `communityMap` → `/map` (خريطة الجالية والمراكز)
   - `briefScanner` → `/services/brief-scanner` (قارئ ومترجم الرسائل الرسمية)
   - `marktplaats` → `/marktplaats` (سوق الجالية والأثاث المجاني)
3. افتح كل صفحة من هذه الصفحات وتأكد من ظهور النصوص باللغة الصحيحة حسب locale المختار (ar/en/nl).
4. تأكد من أن اتجاه النص RTL يعمل بشكل صحيح للغة العربية (ar) وLTR للغات الهولندية والإنجليزية.
5. افتح لوحة التحكم V2 على `https://sgn-drab.vercel.app/[locale]/dashboard/v2` وتأكد من عدم وجود أي مراجع لهذه المفاتيح في صفحاتها.
6. تشغيل `npm run i18n:check` والتأكد من عدم وجود نصوص عربية مباشرة مضافة.
7. تشغيل `npm run typecheck` والتأكد من عدم وجود أخطاء TypeScript.

## د. نتيجة فحص الأخطاء (`npx tsc --noEmit`)

```
✅ تم تشغيل `npm run typecheck` بنجاح — لا توجد أخطاء TypeScript.
```

```
✅ تم تشغيل `npm run i18n:check` بنجاح — لا توجد نصوص عربية مباشرة مضافة في كود الويب.
   الحالي: 1651 سطر / خط الأساس: 1659 سطر.
   👍 تم تحسين 5 ملف.
```

```
✅ تم تشغيل `npm run test:run` بنجاح — 636 اختبار نجح في 55 ملف اختبار.
```

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع:

1. استبدال النصوص الصلبة (hardcoded) في `src/app/[locale]/services/page.tsx` و `src/app/[locale]/marktplaats/page.tsx` بمفاتيح i18n من namespace `marktplaats` في `messages/{ar,en,nl}.json` لتوحيد التعريب.
2. إضافة مفاتيح i18n لأسماء التبويبات (all, gratis, marketplace, services) في `src/app/[locale]/marktplaats/page.tsx` بدلاً من النصوص الصلبة.
3. مراجعة توافق مفاتيح i18n بين الويب (`messages/`) والموبايل (`mobile/i18n/`) لهذه الأقسام الثلاثة.

## المهمة التالية المقترحة:

مراجعة وتوحيد مفاتيح i18n بين الويب والموبايل لأقسام `communityMap` و `briefScanner` و `marktplaats` عبر تشغيل `compare-i18n.mjs` وإضافة أي مفاتيح ناقصة إلى `mobile/i18n/{ar,en,nl}.json`.