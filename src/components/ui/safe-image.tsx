"use client"
import { useEffect, useState } from "react"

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

  // عند التنقل بين المقالات في نفس المسار يتغيّر src دون إعادة تركيب المكوّن،
  // فلا بد من مزامنته وإلا تظهر صورة المقال السابق.
  useEffect(() => {
    setImgSrc(src)
  }, [src])

  return (
    <img
      src={imgSrc}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      sizes={sizes}
      decoding="async"
      onError={() => {
        if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc)
      }}
      className={className}
    />
  )
}
