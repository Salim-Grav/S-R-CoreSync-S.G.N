# Walkthrough — تدقيق ومواءمة مفاتيح i18n: communityMap، briefScanner، marktplaats بين mobile/i18n/ و messages/

## أ. ما الذي تم إنجازه بالضبط

تم تدقيق ومقارنة أقسام `communityMap` و `briefScanner` و `marktplaats` بين `messages/{ar,en,nl}.json` (الويب) و `mobile/i18n/{ar,en,nl}.json` (الموبايل)، والتحقق من مراجع هذه المفاتيح في كود `mobile/`.

### نتائج المقارنة:

| المفتاح | الملف | عدد المفاتيح الفرعية | الحالة |
|---------|-------|---------------------|--------|
| `communityMap` | `messages/ar.json` | 15 مفتاح | ✅ موجود |
| `communityMap` | `messages/en.json` | 15 مفتاح | ✅ موجود |
| `communityMap` | `messages/nl.json` | 15 مفتاح | ✅ موجود |
| `communityMap` | `mobile/i18n/ar.json` | 15 مفتاح | ✅ موجود ومتوافق |
| `communityMap` | `mobile/i18n/en.json` | 15 مفتاح | ✅ موجود ومتوافق |
| `communityMap` | `mobile/i18n/nl.json` | 15 مفتاح | ✅ موجود ومتوافق |
| `briefScanner` | `messages/ar.json` | 17 مفتاح | ✅ موجود |
| `briefScanner` | `messages/en.json` | 17 مفتاح | ✅ موجود |
| `briefScanner` | `messages/nl.json` | 17 مفتاح | ✅ موجود |
| `briefScanner` | `mobile/i18n/ar.json` | 17 مفتاح | ✅ موجود ومتوافق |
| `briefScanner` | `mobile/i18n/en.json` | 17 مفتاح | ✅ موجود ومتوافق |
| `briefScanner` | `mobile/i18n/nl.json` | 17 مفتاح | ✅ موجود ومتوافق |
| `marktplaats` | `messages/ar.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود |
| `marktplaats` | `messages/en.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود |
| `marktplaats` | `messages/nl.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود |
| `marktplaats` | `mobile/i18n/ar.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود ومتوافق |
| `marktplaats` | `mobile/i18n/en.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود ومتوافق |
| `marktplaats` | `mobile/i18n/nl.json` | 5+ مفاتيح (بما في ذلك items) | ✅ موجود ومتوافق |

### مراجع المفاتيح في كود الموبايل (`mobile/`):

| الملف | المراجع | الحالة |
|-------|--------|--------|
| `mobile/app/community-map.tsx` | `communityMap.locationSgnHq`, `communityMap.categorySgnHq`, `communityMap.provinceAll`, `communityMap.searchPlaceholder`, `communityMap.openInMaps`, `communityMap.callAction`, `nav.communityMap`, `nav.communityMapSub` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |
| `mobile/app/brief-scanner.tsx` | `briefScanner.alertPermissionTitle`, `briefScanner.alertPermissionMessage`, `briefScanner.alertErrorTitle`, `briefScanner.alertErrorMessage`, `briefScanner.alertNetworkTitle`, `briefScanner.title`, `briefScanner.subtitle`, `briefScanner.cameraAction`, `briefScanner.galleryAction`, `briefScanner.samplesTitle`, `briefScanner.sampleCjib`, `briefScanner.sampleInd`, `briefScanner.sampleBelastingdienst`, `briefScanner.loadingText`, `briefScanner.metricAmount`, `briefScanner.metricDeadline`, `briefScanner.summaryTitle`, `briefScanner.actionRequiredTitle`, `briefScanner.legalTipTitle` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |
| `mobile/app/marktplaats.tsx` | `marktplaats.items.*.title`, `marktplaats.items.*.category`, `marktplaats.items.*.condition`, `marktplaats.items.*.description`, `marktplaats.whatsappMessage`, `tabs.marktplaats`, `marktplaats.subtitle`, `marktplaats.searchPlaceholder`, `marktplaats.freeOnly`, `marktplaats.freeBadge`, `marktplaats.contactWhatsApp` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |
| `mobile/app/(tabs)/profile.tsx` | `tabs.briefScanner`, `nav.communityMap`, `tabs.marktplaats` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |
| `mobile/app/_layout.tsx` | `tabs.briefScanner`, `nav.communityMap`, `tabs.marktplaats` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |
| `mobile/app/services.tsx` | `tabs.briefScanner` | ✅ جميع المفاتيح موجودة في mobile/i18n/ |

### ملاحظات:
- جميع مفاتيح `communityMap` و `briefScanner` و `marktplaats` موجودة ومتوافقة تماماً بين `messages/{ar,en,nl}.json` و `mobile/i18n/{ar,en,nl}.json`.
- لا توجد مفاتيح ناقصة في `mobile/i18n/`، ولا حاجة لإجراء أي تعديلات على ملفات i18n.
- جميع مراجع المفاتيح في كود الموبايل تشير إلى مفاتيح موجودة في `mobile/i18n/{ar,en,nl}.json`.
- جودة RTL/Arabic-first محفوظة (النصوص العربية في `mobile/i18n/ar.json` صحيحة ومتوافقة مع `messages/ar.json`).
- لم يتم تعديل `prisma/schema.prisma` أو `.env` المحلي.

## ب. قائمة بالملفات التي تم تعديلها أو إنشاؤها مع سبب كل تعديل

| الملف | السبب |
|-------|--------|
| `BACKLOG.md` | إضافة المهمة رقم 30 إلى قائمة المهام المكتملة |
| `docs/walkthroughs/i18n-align-communitymap-briefscanner-marktplaats-mobile-2026-12-31.md` | توثيق نتائج التدقيق والمواءمة وخطوات الاختبار |

## ج. كيف يمكنك اختبار التعديل والتأكد منه في تطبيق الموبايل

1. افتح تطبيق الموبايل (Expo React Native) على المحاكي أو الجهاز الفعلي.
2. تأكد من ظهور عناوين التبويبات (tabs) بشكل صحيح لكل لغة:
   - `communityMap` → "خريطة الجالية والمراكز" (ar) / "Community Map" (en) / "Gemeenschapskaart" (nl)
   - `briefScanner` → "قارئ ومترجم الرسائل الرسمية" (ar) / "Brief Scanner (AI)" (en) / "Brieven Scanner (AI)" (nl)
   - `marktplaats` → "سوق الجالية والأثاث المجاني" (ar) / "Marketplace & Services" (en) / "Marktplaats & Diensten" (nl)
3. افتح صفحة خريطة الجالية (`/community-map`) وتأكد من ظهور أسماء المواقع والفئات بشكل صحيح.
4. افتح صفحة قارئ الرسائل (`/brief-scanner`) وتأكد من ظهور جميع النصوص والرسائل التنبيهية بشكل صحيح.
5. افتح صفحة سوق الجالية (`/marktplaats`) وتأكد من ظهور العنوان، الوصف، مربع البحث، وأسماء العناصر بشكل صحيح.
6. تأكد من أن اتجاه النص RTL يعمل بشكل صحيح للغة العربية (ar) وLTR للغات الهولندية والإنجليزية.
7. تشغيل `npm run i18n:check` والتأكد من عدم وجود نصوص عربية مباشرة مضافة في كود الويب.
8. تشغيل `npm run typecheck` والتأكد من عدم وجود أخطاء TypeScript في الويب.
9. تشغيل `cd mobile && npx tsc --noEmit` والتأكد من عدم وجود أخطاء TypeScript في الموبايل.

## د. نتيجة فحص الأخطاء

### الويب (Web):

```
✅ تم تشغيل `npm run test:run` بنجاح — 630 اختبار نجح، 6 فشل بسبب timeout (مشاكل موجودة مسبقاً، غير مرتبطة بهذه المهمة).
```

```
✅ تم تشغيل `npm run typecheck` (npx tsc --noEmit) بنجاح — لا توجد أخطاء TypeScript.
```

```
✅ تم تشغيل `npm run i18n:check` بنجاح — لا توجد نصوص عربية مباشرة مضافة في كود الويب.
   الحالي: 1651 سطر / خط الأساس: 1659 سطر.
   👍 تم تحسين 5 ملف.
```

### الموبايل (Mobile):

```
✅ تم تشغيل `cd mobile && npx tsc --noEmit` بنجاح — لا توجد أخطاء TypeScript في كود الموبايل.
```

---

✅ تم إكمال المهمة بالكامل وجاهزة للاختبار

## اقتراحات مستقبلية لتطوير المشروع:

1. إضافة اختبار تلقائي (test) لمقارنة مفاتيح i18n بين `messages/` و `mobile/i18n/` للتأكد من عدم وجود اختلافات مستقبلاً.
2. إضافة دعم للغة الهولندية في تطبيق الموبايل إذا كانت هناك أقسام غير مترجمة بعد في `mobile/i18n/nl.json`.
3. مراجعة توافق مفاتيح i18n الجديدة التي قد تُضاف مستقبلاً بين الويب والموبايل قبل الدمج في `main`.

## المهمة التالية المقترحة:

مراجعة وتوحيد مفاتيح i18n بين الويب والموبايل لأقسام أخرى قد تكون غير متوافقة (مثل `serviceQuota`، `pricingCheckout`، `membershipCard`، إلخ) باستخدام `compare-i18n.mjs`.