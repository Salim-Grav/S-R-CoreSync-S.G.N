import { logger } from "@/lib/logger"

function ensureAbsolute(url: string, baseUrl: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url
  try {
    const base = new URL(baseUrl)
    return new URL(url, base.origin).href
  } catch {
    return url
  }
}

async function downloadFile(url: string): Promise<{ buffer: Buffer; contentType: string | null } | null> {
  try {
    const headers: Record<string, string> = { "User-Agent": "SYNL-SyncBot/1.0" }
    if (url.includes("fbcdn.net")) {
      headers["Referer"] = "https://www.facebook.com/"
    }
    const res = await fetch(url, {
      signal: AbortSignal.timeout(30000),
      headers,
    })
    if (!res.ok) return null
    const buffer = Buffer.from(await res.arrayBuffer())
    if (buffer.length < 100) return null
    return { buffer, contentType: res.headers.get("content-type") }
  } catch {
    return null
  }
}


export async function downloadMedia(
  url: string,
  baseUrl: string
): Promise<string | null> {
  if (!url) return null
  if (
    url.startsWith("/") ||
    url.startsWith("data:") ||
    url.startsWith("blob:") ||
    url.startsWith("file://") ||
    url.includes("localhost") ||
    url.includes("sy-nl.org") ||
    url.includes("sgn-indol.vercel.app") ||
    url.includes("sgn-drab.vercel.app")
  ) {
    return url
  }

  let targetUrl = url
  if (url.includes("assets.zyrosite.com/cdn-cgi/image/")) {
    targetUrl = url.replace(/cdn-cgi\/image\/[^/]+\//, "")
  }
  let absoluteUrl = ensureAbsolute(targetUrl, baseUrl)
  let downloaded: { buffer: Buffer; contentType: string | null } | null = null

  // If it's a YouTube thumbnail, try to download higher resolutions first
  if (absoluteUrl.includes("i.ytimg.com/vi/")) {
    const videoIdMatch = absoluteUrl.match(/\/vi\/([^/]+)\//)
    if (videoIdMatch) {
      const videoId = videoIdMatch[1]
      const maxResUrl = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
      const sdResUrl = `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`

      // Try maxresdefault first
      downloaded = await downloadFile(maxResUrl)
      if (downloaded) {
        absoluteUrl = maxResUrl
      } else {
        // Fall back to sddefault
        downloaded = await downloadFile(sdResUrl)
        if (downloaded) {
          absoluteUrl = sdResUrl
        }
      }
    }
  }

  // If we didn't fetch a YouTube thumbnail or higher resolution failed, download the default URL
  if (!downloaded) {
    downloaded = await downloadFile(absoluteUrl)
  }

  if (!downloaded) return null
  const { buffer, contentType } = downloaded

  // Detect YouTube "no thumbnail available" image (usually exactly 1097 bytes, always < 2000 bytes)
  if (absoluteUrl.includes("ytimg.com") && buffer.length <= 2000) {
    logger.info("Sync", `Detected placeholder/unavailable YouTube thumbnail (size: ${buffer.length} bytes) for: ${absoluteUrl}`)
    return null
  }

  return absoluteUrl
}

export function extractIframeUrl(iframeHtml: string): string | null {
  const match = iframeHtml.match(/src=["']([^"']+)["']/)
  if (match) return match[1]

  const srcMatch = iframeHtml.match(/src=(["'])(.*?)\1/)
  if (srcMatch) return srcMatch[2]

  return null
}

export function convertYouTubeUrl(url: string): string {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]+)/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/,
  ]
  for (const pattern of patterns) {
    const match = url.match(pattern)
    if (match) {
      return `https://www.youtube.com/embed/${match[1]}`
    }
  }
  return url
}

export async function processArticleMedia(
  content: string,
  baseUrl: string
): Promise<{
  content: string
  thumbnail: string | null
  mediaUrls: string[]
  iframeUrls: string[]
}> {
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi
  const iframeRegex = /<iframe[^>]+src=["']([^"']+)["'][^>]*>/gi
  let thumbnail: string | null = null
  const downloadedUrls: string[] = []
  const iframeUrls: string[] = []

  let newContent = content

  const imgMatches: { full: string; url: string }[] = []
  let m: RegExpExecArray | null
  while ((m = imgRegex.exec(content)) !== null) {
    imgMatches.push({ full: m[0], url: m[1] })
  }

  for (const img of imgMatches) {
    const localUrl = await downloadMedia(img.url, baseUrl)
    if (localUrl) {
      newContent = newContent.replace(img.url, localUrl)
      downloadedUrls.push(localUrl)
      if (!thumbnail) thumbnail = localUrl
    }
  }

  while ((m = iframeRegex.exec(content)) !== null) {
    const originalSrc = m[1]
    const converted = convertYouTubeUrl(originalSrc)
    iframeUrls.push(converted)
    newContent = newContent.replace(originalSrc, converted)
  }

  return {
    content: newContent,
    thumbnail,
    mediaUrls: downloadedUrls,
    iframeUrls,
  }
}

/**
 * حفظ صورة محلياً تحت مسار public/uploads/news/ مع إضافة لاحقة عشوائية لتجنب التصادم.
 * يعيد المسار العام للصورة.
 */
export async function uploadImageToBlob(
  buffer: Buffer,
  fileName: string,
  _contentType = "image/jpeg"
): Promise<string> {
  const fs = await import("fs")
  const path = await import("path")
  const crypto = await import("crypto")
  const dir = path.join(process.cwd(), "public", "uploads", "news")
  fs.mkdirSync(dir, { recursive: true })
  const suffix = crypto.randomBytes(4).toString("hex")
  const safeName = `${suffix}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`
  fs.writeFileSync(path.join(dir, safeName), buffer)
  return `/uploads/news/${safeName}`
}

