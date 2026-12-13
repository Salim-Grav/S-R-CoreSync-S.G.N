import { prisma } from "@/lib/db";
import { resolveFacebookPageToken } from "@/lib/facebook-token";
import { logger } from "@/lib/logger";
import { tagValue } from "@/lib/post-dedup";
import { extractFacebookPostId } from "@/lib/sync/source-key";
import { downloadMedia } from "@/lib/sync/media";

const GRAPH_API = "https://graph.facebook.com/v19.0";

export function isExpiringCdnUrl(url?: string | null): boolean {
  if (!url) return false;
  return /^https?:\/\/[^/]*fbcdn\.net\//i.test(url.trim());
}

/** يستخرج معرّف منشور فيسبوك سواء كان رقمياً أو بصيغة pfbid أو pageId_postId. */
export function extractAnyFacebookPostId(url: string): string | null {
  const numeric = extractFacebookPostId(url);
  if (numeric) return numeric;
  const pfbid = url.match(/\/posts\/(pfbid[0-9a-zA-Z]+)/)?.[1] || url.match(/[?&]story_fbid=(pfbid[0-9a-zA-Z]+)/)?.[1];
  return pfbid || null;
}

interface GraphAttachmentNode {
  media?: { image?: { src?: string } };
  subattachments?: { data?: Array<{ media?: { image?: { src?: string } } }> };
}

interface GraphPostMediaResponse {
  full_picture?: string;
  attachments?: { data?: GraphAttachmentNode[] };
  error?: { message?: string; code?: number };
}

function pickBestGraphImage(data: GraphPostMediaResponse): { thumbnail: string | null; mediaUrls: string[] } {
  const urls: string[] = [];
  const att = data.attachments?.data?.[0];
  if (att?.media?.image?.src) urls.push(att.media.image.src);
  if (att?.subattachments?.data) {
    for (const sub of att.subattachments.data) {
      if (sub.media?.image?.src) urls.push(sub.media.image.src);
    }
  }
  if (data.full_picture) urls.push(data.full_picture);
  const unique = Array.from(new Set(urls.filter(Boolean)));
  return { thumbnail: unique[0] ?? null, mediaUrls: unique };
}

/** يجلب أحدث رابط صورة لمنشور فيسبوك من Graph API عند انتهاء توقيع fbcdn. */
export async function fetchFreshFacebookImage(
  fbPostId: string,
  token: string,
  pageId?: string | null
): Promise<string | null> {
  const targets = fbPostId.includes("_")
    ? [fbPostId]
    : [
        ...(pageId ? [`${pageId}_${fbPostId}`] : []),
        fbPostId,
      ];

  for (const target of targets) {
    try {
      const url = `${GRAPH_API}/${encodeURIComponent(target)}?fields=full_picture,attachments&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as GraphPostMediaResponse;
      if (json.error) continue;
      const { thumbnail } = pickBestGraphImage(json);
      if (thumbnail) return thumbnail;
    } catch {
      // جرّب المعرّف التالي
    }
  }
  return null;
}

/**
 * يُعالج رابط fbcdn منتهي الصلاحية: يبحث عن المقال في قاعدة البيانات،
 * يجلب رابطاً جديداً من Graph API، يرفعه لـ Vercel Blob إن كان مضبوطاً،
 * ويحدّث المقال حتى لا يتكرر الفشل في الطلبات القادمة.
 */
export async function healExpiredFacebookImage(expiredUrl: string): Promise<string | null> {
  try {
    const token = await resolveFacebookPageToken();
    if (!token) return null;

    const post = await prisma.post.findFirst({
      where: {
        source: "facebook-sgn",
        OR: [
          { image: expiredUrl },
          { content: { contains: expiredUrl } },
        ],
      },
      select: { id: true, image: true, content: true, tags: true },
    });
    if (!post) return null;

    const sourceTag = tagValue(post.tags, "__source:");
    const sourceUrl = sourceTag?.replace(/^facebook-sgn:/, "") || "";
    if (!sourceUrl) return null;

    const fbPostId = extractAnyFacebookPostId(sourceUrl);
    if (!fbPostId) return null;

    const pageIdFromUrl = sourceUrl.match(/facebook\.com\/(\d+)\//)?.[1] || null;
    const configuredPageId = process.env.FACEBOOK_PAGE_ID || null;
    const freshRaw =
      (await fetchFreshFacebookImage(fbPostId, token, configuredPageId)) ||
      (pageIdFromUrl && pageIdFromUrl !== configuredPageId
        ? await fetchFreshFacebookImage(fbPostId, token, pageIdFromUrl)
        : null);

    if (!freshRaw) return null;

    // نرفعها إلى Vercel Blob إن كان مضبوطاً، وإلا نحتفظ بالرابط الجديد الصالح.
    const stored = (await downloadMedia(freshRaw, sourceUrl)) || freshRaw;

    const updates: { image?: string; content?: string } = {};
    if (post.image === expiredUrl || !post.image) {
      updates.image = stored;
    }
    if (post.content && post.content.includes(expiredUrl)) {
      updates.content = post.content.split(expiredUrl).join(stored);
    }

    if (Object.keys(updates).length > 0) {
      await prisma.post.update({
        where: { id: post.id },
        data: updates,
      });
    }

    return stored;
  } catch (err) {
    logger.warn("MediaHeal", "Failed to heal expired Facebook image:", err instanceof Error ? err.message : err);
    return null;
  }
}
