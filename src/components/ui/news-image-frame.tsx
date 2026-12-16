"use client";

import { useEffect, useState } from "react";

/**
 * إطار صورة لبطاقات الأخبار:
 *   - الصورة مقصوصة بالنسبة الصحيحة من الخادم عند استخدام `/api/media?u=...&s=card`
 *   - عند عرض صور مباشرة (نطاقات غير مدرجة في MEDIA_PROXY_DOMAINS)، تُحافظ على النسبة الأصلية
 *     عبر `object-contain` مع تغطية الفراغات من الخلفية `object-cover` + `backdrop-blur`.
 *   - البديل الأخضر يظهر **فقط** عند فشل التحميل (`onError`).
 *   - `referrerPolicy="no-referrer"` لمنع حجب صور فيسبوك.
 */
interface Props {
  /** رابط الصورة بعد المعالجة (بروكسي /api/media أو رابط خارجي) */
  src: string;
  /** رابط البديل الأخضر المستخدم عند فشل الصورة */
  fallbackSrc: string;
  alt?: string;
  /** نسبة الحاوية — تُمرَّر كـ class مع aspect-[…] */
  className?: string;
  /** كلاس للطبقة الفوقية فقط (للتأثيرات مثل hover) */
  imageClassName?: string;
  width?: number;
  height?: number;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  sizes?: string;
  /** يمرّر onError المخصّص (مثل تدرّج صور يوتيوب maxres ← hq) */
  onError?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}

export default function NewsImageFrame({
  src,
  fallbackSrc,
  alt = "",
  className = "",
  imageClassName = "",
  width,
  height,
  loading = "lazy",
  fetchPriority,
  sizes,
  onError,
}: Props) {
  const [imgSrc, setImgSrc] = useState(src);

  // عند تغيير المقال (نفس المسار) يتغيّر src دون إعادة تركيب المكوّن
  useEffect(() => {
    setImgSrc(src);
  }, [src]);

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // المعالج المخصّص أولاً (مثل صور يوتيوب) — وإن لم يغيّر الـ src ننتقل للبديل
    if (onError) {
      const before = e.currentTarget.getAttribute("src");
      onError(e);
      if (e.currentTarget.getAttribute("src") !== before) return;
    }
    if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc);
  };

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* الخلفية: تغطي الفراغات وتشبه اللون الطبيعي للبطاقة */}
      <img
        src={imgSrc}
        alt=""
        aria-hidden="true"
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        sizes={sizes}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={handleError}
        className="absolute inset-0 w-full h-full object-cover backdrop-filter backdrop-blur-xl scale-110 opacity-30"
      />
      {/* الصورة الواصلة: تحافظ على النسبة الأصلية أو تقصّها حسب الحاوية */}
      <img
        src={imgSrc}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        sizes={sizes}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={handleError}
        className={`absolute inset-0 w-full h-full object-contain ${imageClassName}`}
      />
    </div>
  );
}