# دليل الإطلاق الموحّد للويب والموبايل والمتاجر

## الفروع
- **`dev`**: كل التعديلات والتجارب الجديدة بتنزل عليه أولاً.
- **`main`**: الموقع الحي (`https://www.sy-nl.com`) مربوط به عبر **Coolify**.

## خطوات إطلاق إصدار جديد (مثلاً `v1.1.0`)
1. حدّث رقم النسخة في ملفين ليكون متطابقاً:
   - `package.json` (`"version": "1.1.0"`)
   - `mobile/app.json` (`"version": "1.1.0"`)
2. ادمج التعديلات من `dev` إلى `main`:
   ```bash
   git checkout main
   git merge dev
   git push origin main
   ```
3. أنشئ وسم الإصدار (ينشئ **GitHub Release** تلقائياً عبر `.github/workflows/release.yml`):
   ```bash
   git tag -a v1.1.0 -m "Release v1.1.0"
   git push origin v1.1.0
   ```

## النشر على المتاجر
| المنصة / المتجر | الطريقة |
| --- | --- |
| **الويب + PWA** | تلقائي عبر **Coolify** عند الدمج إلى `main` (يدعم التثبيت على الكمبيوتر والموبايل والآيباد والتابلت) |
| **Apple App Store + iPad** | `cd mobile && npx eas build --platform ios --profile production` (مفعّل `supportsTablet: true`) |
| **Google Play + Android Tablets** | `cd mobile && npx eas build --platform android --profile production` |
| **Huawei AppGallery / المتاجر الصينية** | `cd mobile && npx eas build --platform android --profile preview-apk` ورفع ملف `APK` |
| **Microsoft Store** | عبر **PWABuilder** باستخدام الرابط `https://www.sy-nl.com` |
