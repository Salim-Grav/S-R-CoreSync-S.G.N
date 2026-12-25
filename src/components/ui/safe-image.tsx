"use client"
import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { isOptimizableImageSrc } from "@/lib/image-allowlist"

interface Props {
  src: string
  alt: string
  fallbackSrc: string
  className?: string
  width?: number
  height?: number
  loading?: "lazy" | "eager"
  fetchPriority?: "high" | "low" | "auto"
  sizes?: string
}

/**
 * صورة آمنة: تزامن `src` عند التنقل وتبدّل إلى البديل عند الفشل.
 * نمرّر `width/height` دائماً لتقليل الـ CLS، و`fetchPriority="high"` للصورة الرئيسية.
 *
 * التحسين: نستخدم `next/image` (AVIF/WebP + `srcset` حسب `sizes`) فقط للملفات
 * المحلية الثابتة (`/images/...`, `/logo.png`) والنطاقات المسجّلة في
 * `images.remotePatterns`. أما صور الأخبار فتمرّ عبر `/api/media?u=...` (كاش
 * Vercel + WebP) وهي مسارات بquery يرفضها محسّن الصور، فتبقى `<img>` عادي.
 * القرار في `isOptimizableImageSrc` — لا تكرّره هنا.
 */
export default function SafeImage({
  src,
  alt,
  fallbackSrc,
  className,
  width,
  height,
  loading = "lazy",
  fetchPriority,
  sizes,
}: Props) {
  const [imgSrc, setImgSrc] = useState(src)
  const imgRef = useRef<HTMLImageElement | null>(null)

  // عند التنقل بين المقالات في نفس المسار يتغيّر src دون إعادة تركيب المكوّن،
  // فلا بد من مزامنته وإلا تظهر صورة المقال السابق.
  useEffect(() => {
    setImgSrc(src)
  }, [src])

  // التقاط فشل تحميل الصورة إذا حدث قبل اكتمال Hydration
  useEffect(() => {
    const el = imgRef.current
    if (el && el.complete && el.naturalWidth === 0 && imgSrc !== fallbackSrc) {
      setImgSrc(fallbackSrc)
    }
  }, [imgSrc, fallbackSrc])

  const handleError = () => {
    if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc)
  }

  // `next/image` يحتاج أبعاداً صريحة (أو fill) — بدونها نبقى على <img>
  const canOptimize =
    Boolean(width && height) && isOptimizableImageSrc(imgSrc)
  // 🚨 Next يرفض `priority` مع `loading="lazy"` (يرمي استثناءً يوقف الصفحة).
  // الصورة الرئيسية تُحمَّل eager دائماً، والبقية حسب الطلب.
  const isPriority = fetchPriority === "high"

  if (canOptimize) {
    return (
      <Image
        src={imgSrc}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        loading={isPriority ? "eager" : loading}
        priority={isPriority}
        onError={handleError}
        referrerPolicy="no-referrer"
        className={className}
      />
    )
  }

  return (
    <img
      ref={imgRef}
      src={imgSrc}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      sizes={sizes}
      decoding="async"
      onError={handleError}
      referrerPolicy="no-referrer"
      className={className}
    />
  )
}
