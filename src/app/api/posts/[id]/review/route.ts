import { NextResponse } from "next/server";
import path from "path";
import { existsSync } from "fs";
import { prisma } from "@/lib/db";
import { publishToFacebookPage } from "@/lib/facebook-publish";
import {
  publishToInstagram,
  publishToLinkedIn,
  publishToTelegram,
  publishToTikTok,
  publishToX,
  type PlatformPublishResult,
  type SocialPlatform,
} from "@/lib/social-publishers";
import { generateSocialImages, type SocialImageVariants } from "@/lib/social-image";
import { notifyAdmins, notifyUser } from "@/lib/notify";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const {
      action,
      syncToFacebook = true,
      platforms,
    }: {
      action: "APPROVE" | "REJECT" | "CHANGES_REQUESTED";
      syncToFacebook?: boolean;
      platforms?: SocialPlatform[];
    } = await req.json();

    // 1. جلب المنشور والتأكد من وجوده
    const post = await prisma.post.findUnique({ where: { id } });
    if (!post) {
      return NextResponse.json({ error: "المنشور غير موجود" }, { status: 404 }); // i18n-ignore
    }

    // 2. إذا كان الطلب رفضاً أو طلب تعديل
    if (action === "REJECT" || action === "CHANGES_REQUESTED") {
      const updated = await prisma.post.update({
        where: { id },
        data: {
          status: action === "REJECT" ? "rejected" : "changes_requested",
          published: false,
        },
      });
      if (post.authorId) {
        await notifyUser({
          userId: post.authorId,
          title: action === "REJECT" ? "تم رفض منشورك" : "مطلوب تعديل على منشورك", // i18n-ignore
          message: post.title,
          link: `/news/${post.slug || post.id}`,
        });
      }
      return NextResponse.json({ ok: true, post: updated });
    }

    // 3. عند الموافقة: تجهيز رابط المقال والصورة وتوليد مقاسات المنصات إن أمكن
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.sy-nl.com";
    const postUrl = `${appUrl}/news/${post.slug || post.id}`;
    const baseMessage = `${post.title}\n\n${post.excerpt || ""}`.trim();

    let socialImages: SocialImageVariants | null = null;
    if (post.image && post.image.startsWith("/")) {
      const localPath = path.join(process.cwd(), "public", post.image.replace(/^\/+/, ""));
      if (existsSync(localPath)) {
        try {
          socialImages = await generateSocialImages(post.id, localPath);
        } catch {
          socialImages = null;
        }
      }
    }

    const absUrl = (relOrAbs?: string | null) => {
      if (!relOrAbs) return null;
      return relOrAbs.startsWith("http") ? relOrAbs : `${appUrl}${relOrAbs}`;
    };

    const landscapeUrl = absUrl(socialImages?.landscape || post.image);
    const squareUrl = absUrl(socialImages?.square || post.image);

    // تحديد المنصات المطلوب النشر عليها
    const selected: SocialPlatform[] =
      Array.isArray(platforms) && platforms.length > 0
        ? platforms
        : syncToFacebook
        ? ["facebook"]
        : [];

    let previousStatus: Record<string, PlatformPublishResult> = {};
    if (post.socialStatusJson) {
      try {
        const parsed = JSON.parse(post.socialStatusJson);
        if (parsed && typeof parsed.platforms === "object") {
          previousStatus = parsed.platforms;
        }
      } catch {
        previousStatus = {};
      }
    }

    let facebookPostId = post.facebookPostId;
    let syncedToFbAt = post.syncedToFbAt;
    let syncError: string | null = null;

    let telegramMessageId = post.telegramMessageId;
    let syncedToTgAt = post.syncedToTgAt;
    let tgSyncError: string | null = null;

    const tasks: Promise<PlatformPublishResult>[] = [];

    for (const platform of selected) {
      if (platform === "facebook") {
        if (facebookPostId) {
          tasks.push(Promise.resolve({ platform: "facebook", status: "published", externalId: facebookPostId }));
        } else {
          tasks.push(
            publishToFacebookPage({ message: baseMessage, link: postUrl, imageUrl: landscapeUrl })
              .then((r): PlatformPublishResult => ({ platform: "facebook", status: "published", externalId: r.facebookPostId }))
              .catch((err: unknown): PlatformPublishResult => ({
                platform: "facebook",
                status: "failed",
                error: err instanceof Error ? err.message : "Facebook publish failed",
              }))
          );
        }
      } else if (platform === "telegram") {
        if (telegramMessageId) {
          tasks.push(Promise.resolve({ platform: "telegram", status: "published", externalId: telegramMessageId }));
        } else {
          tasks.push(publishToTelegram({ message: baseMessage, link: postUrl, imageUrl: landscapeUrl }));
        }
      } else if (platform === "instagram") {
        if (previousStatus.instagram?.externalId) {
          tasks.push(Promise.resolve(previousStatus.instagram));
        } else {
          tasks.push(publishToInstagram({ message: baseMessage, link: postUrl, imageUrl: squareUrl }));
        }
      } else if (platform === "linkedin") {
        tasks.push(publishToLinkedIn());
      } else if (platform === "x") {
        tasks.push(publishToX());
      } else if (platform === "tiktok") {
        tasks.push(publishToTikTok());
      }
    }

    const settled = await Promise.allSettled(tasks);
    const platformResults: Record<string, PlatformPublishResult> = { ...previousStatus };

    for (const item of settled) {
      if (item.status === "fulfilled") {
        const res = item.value;
        platformResults[res.platform] = res;
        if (res.platform === "facebook") {
          if (res.status === "published" && res.externalId) {
            facebookPostId = res.externalId;
            syncedToFbAt = syncedToFbAt || new Date();
            syncError = null;
          } else if (res.status === "failed") {
            syncError = res.error || "Facebook publish failed";
          }
        }
        if (res.platform === "telegram") {
          if (res.status === "published" && res.externalId) {
            telegramMessageId = res.externalId;
            syncedToTgAt = syncedToTgAt || new Date();
            tgSyncError = null;
          } else if (res.status === "failed") {
            tgSyncError = res.error || "Telegram publish failed";
          }
        }
      }
    }

    const socialStatusJson = JSON.stringify({
      images: socialImages,
      platforms: platformResults,
    });

    // 4. تحديث قاعدة البيانات بالحالة النهائية وبيانات المنصات
    const updatedPost = await prisma.post.update({
      where: { id },
      data: {
        status: "published",
        published: true,
        publishedAt: post.publishedAt || new Date(),
        facebookPostId,
        syncedToFbAt,
        syncError,
        telegramMessageId,
        syncedToTgAt,
        tgSyncError,
        socialStatusJson,
      },
    });

    if (post.authorId) {
      await notifyUser({
        userId: post.authorId,
        title: "تم اعتماد ونشر منشورك", // i18n-ignore
        message: post.title,
        link: `/news/${post.slug || post.id}`,
      });
    }

    if (syncError || tgSyncError) {
      await notifyAdmins({
        title: "تعذّرت مزامنة منشور مع إحدى المنصات", // i18n-ignore
        message: `${post.title} — ${[syncError, tgSyncError].filter(Boolean).join(" | ")}`,
        link: "/dashboard/v2/approvals",
        push: false,
      });
    }

    return NextResponse.json({
      ok: true,
      post: updatedPost,
      facebookSynced: Boolean(facebookPostId),
      telegramSynced: Boolean(telegramMessageId),
      syncError,
      tgSyncError,
      socialImages,
      platformResults,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "حدث خطأ داخلي في الخادم"; // i18n-ignore
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
