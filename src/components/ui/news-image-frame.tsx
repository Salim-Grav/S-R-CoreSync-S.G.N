"use client"

import { useEffect, useState } from "react"

/**
 * إطار صورة بطبقتين لبطاقات الأخبار:
 *   - طبقة خلفية: نفس الصورة `object-cover` + `blur-xl` + `scale-110` + `opacity-40`
 *     لملء الإطار العريض بدل الشريط الفارغ.
 *   - طبقة أمامية: نفس الصورة `object-contain` + `relative z-10` — تضمن ظهور
 *     100% من الصورة/الملصق (البوستات المربعة من فيسبوك) بدون أي قصّ.
 *
 * البديل الأخضر (بطاقة SGN النصية) يظهر **فقط** عند فشل التحميل (`onError`).
 * `referrerPolicy="no-referrer"` على الطبقتين حتى لا تُحجب صور فيسبوك.
 */
interface Props {
  /** رابط الصورة بعد المعالجة (بروكسي /api/media أو رابط خارجي) */
  src: string
  /** رابط البديل الأخضر المستخدم عند فشل الصورة */
  fallbackSrc: string
  alt?: string
  /** نسبة الحاوية — تُمرَّر كـ class مع aspect-[…] */
  className?: string
  /** كلاس طبقات الصور داخل الحاوية */
  imageClassName?: string
  width?: number
  height?: number
  loading?: "lazy" | "eager"
  fetchPriority?: "high" | "low" | "auto"
  sizes?: string
  /** يمرّر onError المخصّص (مثل تدرّج صور يوتيوب maxres ← hq) */
  onError?: (e: React.SyntheticEvent<HTMLImageElement>) => void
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
  const [imgSrc, setImgSrc] = useState(src)

  // عند تغيير المقال (نفس المسار) يتغيّر src دون إعادة تركيب المكوّن
  useEffect(() => {
    setImgSrc(src)
  }, [src])

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // المعالج المخصّص أولاً (مثل صور يوتيوب) — وإن لم يغيّر الـ src ننتقل للبديل
    if (onError) {
      const before = e.currentTarget.getAttribute("src")
      onError(e)
      if (e.currentTarget.getAttribute("src") !== before) return
    }
    if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc)
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* الخلفية المموّهة — تملأ الإطار دون قصّ مهم */}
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
        className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-40"
      />
      {/* المقدمة — الصورة كاملة بلا قصّ */}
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
        className={`relative z-10 w-full h-full object-contain ${imageClassName}`}
      />
    </div>
  )
}
