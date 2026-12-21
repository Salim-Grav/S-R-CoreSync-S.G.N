import { prisma } from "../db"
import type { ExtractedArticle } from "./types"
import crypto from "crypto"
import { logger } from "@/lib/logger"
import { computeSourceKey, keyTag, appendKeyTag } from "./source-key"
import { isGenericImageUrl, tagValue } from "@/lib/post-dedup"
import { sanitizeSyncedContent } from "@/lib/sanitize-html"
import { appendPartnerReadMoreLink, resolveSyncedPostOrigin, type PostNewsCategory } from "@/lib/news-origin"
import { uploadImageToBlob } from "./media"

function generateContentHash(article: ExtractedArticle): string {
  const content = `${article.title}|${article.excerpt}|${article.sourceUrl}`
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16)
}

/**
 * يجلب صورة خارجية ويخزّنها في Vercel Blob إن توفّر التوكن.
 * يُعيد الرابط الدائم للـ Blob عند النجاح، أو الرابط الأصلي عند أي فشل
 * (شبكة، نوع محتوى غير صورة، توكن مفقود، إلخ) حتى لا تتعطل المزامنة.
 */
async function uploadExternalImageToBlob(
  imageUrl: string,
  sourceUrl: string
): Promise<string> {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token) return imageUrl

  // لا نرفع صوراً من Vercel Blob أو من مسارات API محلية أو من Unsplash (صور عامة مشتركة)
  if (
    imageUrl.includes("vercel-storage.com") ||
    imageUrl.includes("/api/") ||
    imageUrl.includes("unsplash.com")
  ) {
    return imageUrl
  }

  try {
    const headers: Record<string, string> = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    }
    const res = await fetch(imageUrl, {
      signal: AbortSignal.timeout(5000),
      headers,
    })
    if (!res.ok) return imageUrl
    const contentType = res.headers.get("content-type") ?? ""
    if (!contentType.startsWith("image/")) return imageUrl
    const buffer = Buffer.from(await res.arrayBuffer())
    const fileName = `${crypto.createHash("sha1").update(imageUrl).digest("hex").slice(0, 20)}.jpg`
    const blobUrl = await uploadImageToBlob(buffer, fileName, contentType)
    return blobUrl
  } catch {
    return imageUrl
  }
}

function generateSlug(title: string): string {
  return title
    .trim()
    .replace(/[^\w\s\u0600-\u06FF-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase()
    .slice(0, 80)
    .replace(/^-|-$/g, "")
}

/**
 * يولّد ملخّصاً عربياً موجزاً (٢-٣ جمل) عبر مزوّد الذكاء الاصطناعي.
 * يُرجِع null عند أي فشل أو إن خرج الناتج عن العزل اللغوي العربي،
 * حتى لا نُدخل نصاً غير عربي إلى القسم العربي ولا نُفشل المزامنة.
 */
async function generatePostSummary(
  title: string,
  content: string,
  excerpt?: string | null
): Promise<string | null> {
  try {
    // نلخّص العنوان + النص المتاح — نأخذ الأطول بين المقتطف والجسم (مُنزَّعَين من HTML).
    const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    const ex = strip(excerpt || "")
    const body = strip(content || "")
    const plain = body.length > ex.length ? body : ex
    if (plain.length < 300) return null
    const { generateSummary } = await import("@/lib/ai/text")
    const summary = (await generateSummary(title, plain.slice(0, 2000), "ar")).trim()
    return /[\u0600-\u06FF]/.test(summary) ? summary : null
  } catch (err) {
    logger.warn("Sync", "AI summary failed:", err instanceof Error ? err.message : err)
    return null
  }
}

async function getOrCreateSyncUser(): Promise<string> {
  let user = await prisma.user.findFirst({
    where: { role: "admin" },
    orderBy: { id: "asc" },
  })

  if (!user) {
    user = await prisma.user.findFirst({
      orderBy: { id: "asc" },
    })
  }

  if (!user) {
    user = await prisma.user.create({
      data: {
        name: "System Sync",
        email: "sync@sy-nl.local",
        role: "admin",
        password: crypto.randomBytes(32).toString("hex"),
      },
    })
  }

  return user.id
}

const EXISTING_SELECT = {
  id: true,
  category: true,
  tags: true,
  image: true,
  content: true,
  source: true,
  sourceKey: true,
  createdAt: true,
} as const

function needsImageRefresh(image: string | null | undefined): boolean {
  if (!image || isGenericImageUrl(image)) return true
  const trimmed = image.trim()
  if (/^https?:\/\/[^/]*fbcdn\.net\//i.test(trimmed)) return true
  // رابط صفحة ويب غير مصوّرة (مثل sy-nl.org/nbdh-aljalyh) حُفظ خطأً كصورة
  if (trimmed.includes("sy-nl.org/nbdh-aljalyh")) return true
  if (process.env.BLOB_READ_WRITE_TOKEN && /^https?:\/\//i.test(trimmed) && !trimmed.includes("vercel-storage.com")) {
    return true
  }
  return false
}

function safePublishDate(date: Date | undefined): Date {
  if (!date || isNaN(date.getTime())) return new Date()
  const now = Date.now()
  // لا نسمح لتاريخ مستقبلي شاذ بتثبيت خبر قديم في المقدمة للأبد.
  if (date.getTime() > now + 5 * 60_000) return new Date(now)
  return date
}

async function findExistingBySourceInfo(source: string, url: string, locale: string) {
  return await prisma.post.findFirst({
    where: { tags: { contains: `__source:${source}:${url}` }, locale },
    select: EXISTING_SELECT,
  })
}

async function findExistingByContentHash(hash: string, locale: string) {
  return await prisma.post.findFirst({
    where: { tags: { contains: `__hash:${hash}` }, locale },
    select: EXISTING_SELECT,
  })
}

async function findExistingByStableKey(sourceKey: string, locale: string) {
  return await prisma.post.findFirst({
    where: {
      OR: [
        { sourceKey, locale },
        { tags: { contains: keyTag(sourceKey) }, locale },
      ],
    },
    select: EXISTING_SELECT,
  })
}

/**
 * صورة قناة/موقع عامة تُستخدم لعدة أخبار مختلفة ليست صورة للخبر.
 * نكتشفها بمقارنة الوسوم: إن كانت مستخدمة من خبر آخر (مفتاح مختلف)
 * فهي صورة مشتركة ولا يجوز حفظها كصورة لهذا الخبر.
 */
async function isSharedImage(
  image: string,
  sourceKey: string,
  sourceTag: string
): Promise<boolean> {
  if (isGenericImageUrl(image)) return true
  try {
    const rows = await prisma.post.findMany({
      where: { image },
      select: { tags: true },
      take: 60,
    })
    for (const row of rows) {
      const key = tagValue(row.tags, "__key:")
      if (key) {
        if (key !== sourceKey) return true
        continue
      }
      // صف قديم بلا مفتاح: نفس الخبر له وسم مصدر مطابق تماماً
      const otherSource = tagValue(row.tags, "__source:")
      if (otherSource && otherSource !== sourceTag) return true
    }
  } catch (err) {
    logger.warn("Sync", "image ownership check failed:", err instanceof Error ? err.message : err)
  }
  return false
}

export interface SyncArticleOptions {
  isOfficialPartner?: boolean
  newsCategory?: PostNewsCategory
  sourceLabel?: string | null
}

export async function syncArticleToDb(
  article: ExtractedArticle,
  category: string,
  locale: string = "ar",
  options?: SyncArticleOptions
): Promise<{ status: "new" | "updated" | "skipped"; id?: string }> {
  const contentHash = generateContentHash(article)

  const sourceInfo = `${article.source || "unknown"}:${article.sourceUrl}`
  const sourceKey = computeSourceKey({
    source: article.source || "unknown",
    sourceUrl: article.sourceUrl,
    stableId: article.stableId,
    videoId: article.videoId,
  })
  const existingByKey = await findExistingByStableKey(sourceKey, locale)
  const existingByUrl = await findExistingBySourceInfo(article.source || "unknown", article.sourceUrl, locale)
  const existingByHash = await findExistingByContentHash(contentHash, locale)

  const existing = existingByKey || existingByUrl || existingByHash
  if (existing) {
    const updates: Record<string, unknown> = {}
    if (existing.category !== category) updates.category = category

    // نمنح الصفوف القديمة هوية ثابتة حتى تتوقف إعادة المزامنة عن تكرارها،
    // ونملأ العمود الجديد حتى إن كان الوسم موجوداً من قبل (صفوف ما قبل الترحيل).
    if (!tagValue(existing.tags, "__key:")) {
      updates.tags = appendKeyTag(existing.tags, sourceKey)
    }
    if (existing.sourceKey !== sourceKey) {
      updates.sourceKey = sourceKey
    }

    // تحديث الصور المنتهية (fbcdn.net) أو المفقودة أو ترحيلها إلى Vercel Blob،
    // وتصحيح تاريخ النشر لمنشورات فيسبوك ليبقى الترتيب الزمني دقيقاً.
    if (
      article.image &&
      needsImageRefresh(existing.image) &&
      !(await isSharedImage(article.image, sourceKey, sourceInfo))
    ) {
      try {
        const blobUrl = await uploadExternalImageToBlob(article.image, article.sourceUrl)
        if (blobUrl && blobUrl !== existing.image) {
          updates.image = blobUrl
        }
      } catch {
        updates.image = article.image
      }
    }

    if (
      (existing.source === "facebook-sgn" || article.source === "facebook-sgn") &&
      existing.content?.includes("fbcdn.net") &&
      article.content
    ) {
      try {
        const { processArticleMedia } = await import("./media")
        const mediaResult = await processArticleMedia(article.content, article.sourceUrl)
        updates.content = sanitizeSyncedContent(mediaResult.content)
      } catch {
        // نبقي المحتوى الحالي عند فشل المعالجة
      }
    }

    if (article.source === "facebook-sgn" && article.publishedAt && !isNaN(article.publishedAt.getTime())) {
      const normalized = safePublishDate(article.publishedAt)
      if (Math.abs(existing.createdAt.getTime() - normalized.getTime()) > 60_000) {
        updates.createdAt = normalized
      }
    }

    if (Object.keys(updates).length > 0) {
      await prisma.post.update({
        where: { id: existing.id },
        data: updates as any,
      })
      return { status: "updated", id: existing.id }
    }
    return { status: "skipped" }
  }

  const baseSlug = generateSlug(article.title)
  const slug = locale === "ar" ? baseSlug : `${baseSlug}-${locale}`

  if (slug) {
    const existingSlug = await prisma.post.findUnique({ where: { slug } })
    if (existingSlug) return { status: "skipped" }
  }

  const authorId = await getOrCreateSyncUser()

  const tags = appendKeyTag(
    [
      ...article.tags,
      `__hash:${contentHash}`,
      `__source:${sourceInfo}`,
    ].join(","),
    sourceKey
  )

  let finalContent = article.content
  let finalImage = (article.image && !article.image.includes('cdn.sananews.sy')) ? article.image : null

  try {
    const { processArticleMedia, downloadMedia } = await import("./media")
    // Process content (download any images in content)
    const mediaResult = await processArticleMedia(article.content, article.sourceUrl)
    finalContent = mediaResult.content

    // Process main article.image
    if (article.image) {
      const blobUrl = await uploadExternalImageToBlob(article.image, article.sourceUrl)
      if (blobUrl) {
        finalImage = blobUrl
      }
    } else if (mediaResult.thumbnail) {
      finalImage = mediaResult.thumbnail
    }
  } catch (err) {
    logger.error("Sync", "Error downloading media in syncArticleToDb:", err)
  }

  // خلاصات RSS كثيرة بلا صورة (لا `<enclosure>` ولا `<media:content>`). نزور صفحة
  // المصدر مرة واحدة فقط — بميزانية محدودة لكل تشغيل — لالتقاط og:image أو أول
  // صورة داخل المقال، بدل أن يظهر الخبر بالـ placeholder للأبد.
  if (!finalImage && article.sourceUrl) {
    const { canBackfillNow, fetchArticleImage } = await import("./image-backfill")
    if (canBackfillNow()) {
      const backfilled = await fetchArticleImage(article.sourceUrl)
      if (backfilled && !isGenericImageUrl(backfilled)) {
        const blobUrl = await uploadExternalImageToBlob(backfilled, article.sourceUrl)
        if (blobUrl) {
          finalImage = blobUrl
        }
        logger.info("Sync", `Backfilled image from source page: ${article.sourceUrl.slice(0, 80)}`)
      }
    }
  }

  // صورة مشتركة بين أخبار مختلفة = صورة قناة/شعار، ليست صورة هذا الخبر.
  // نتركها فارغة ليعرض الواجهةPlaceholder فريداً بعنوان المقال.
  if (finalImage && (await isSharedImage(finalImage, sourceKey, sourceInfo))) {
    finalImage = null
  }

  // 🛡️ تنقية عند الكتابة أيضاً: المحتوى يأتي من مصادر خارجية ويُخزَّن ثم يُحقن
  // في الصفحة. التنقية عند القراءة موجودة، لكن منع التخزين نفسه يزيل الخطر من الجذر.
  const origin = resolveSyncedPostOrigin(
    article.source,
    options?.newsCategory,
    options?.sourceLabel
  )
  const isOfficialPartner = options?.isOfficialPartner !== false
  const postStatus = isOfficialPartner ? "published" : "pending_review"
  const isPublished = isOfficialPartner
  const safeContent = sanitizeSyncedContent(finalContent)
  const enrichedContent =
    origin.newsCategory === "partner_general"
      ? appendPartnerReadMoreLink(safeContent, article.sourceUrl, locale)
      : safeContent

  const mediaDept =
    origin.newsCategory === "partner_general"
      ? await (prisma as any).department?.findUnique?.({
        where: { slug: "media" },
        select: { id: true },
      }).catch(() => null)
      : null

  const post = await prisma.post.create({
    data: {
      title: article.title,
      content: enrichedContent,
      excerpt: article.excerpt || null,
      image: finalImage,
      videoId: article.videoId || null,
      sourceKey,
      category,
      tags,
      source: article.source || article.sourceUrl,
      newsCategory: origin.newsCategory,
      sourceLabel: origin.sourceLabel,
      departmentId: mediaDept?.id ?? null,
      status: postStatus,
      featured: false,
      published: isPublished,
      publishedAt: isPublished ? safePublishDate(article.publishedAt) : null,
      slug: slug || undefined,
      authorId,
      locale,
      createdAt: safePublishDate(article.publishedAt),
    },
  })

  // 🤖 ملخّص ذكي (٢-٣ جمل) للخبر العربي — يُعرض في بطاقات قسم الأخبار.
  // غير حرج: أي فشل هنا لا يجوز أن يُسقط المزامنة أو يمنع حفظ الخبر.
  if (locale === "ar") {
    const summary = await generatePostSummary(article.title, finalContent, article.excerpt)
    if (summary) {
      await prisma.post.update({ where: { id: post.id }, data: { summary } })
    }
  }

  return { status: "new", id: post.id }
}

