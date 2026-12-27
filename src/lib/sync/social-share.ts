/**
 * social-share.ts
 * أداة للنشر على الشبكات الاجتماعية (فيسبوك، إنستغرام) مباشرة أو عبر Webhook
 */

import { SITE_URL } from "@/lib/site";
import { logger } from "@/lib/logger";
import { publishToFacebookPage } from "@/lib/facebook-publish";
import {
  publishToInstagram,
  publishToTelegram,
  type PlatformPublishResult,
} from "@/lib/social-publishers";

interface PostData {
  id: string;
  title: string;
  slug: string | null;
  content: string;
  excerpt: string | null;
  image: string | null;
  category: string;
  createdAt: Date;
}

export async function triggerSocialShare(post: PostData, platforms: string[]) {
  if (!platforms || platforms.length === 0) {
    return;
  }

  // تحديد النطاق الأساسي لبناء الروابط الكاملة
  const baseUrl = SITE_URL;

  // بناء رابط الخبر الكامل
  const postUrl = post.slug ? `${baseUrl}/news/${post.slug}` : `${baseUrl}/news`;

  // بناء رابط الصورة الكامل إذا كانت موجودة
  let imageUrl = post.image;
  if (imageUrl && imageUrl.startsWith("/")) {
    imageUrl = `${baseUrl}${imageUrl}`;
  }

  const message = `${post.title}\n\n${post.excerpt || post.content.replace(/<[^>]*>/g, "").slice(0, 300)}...`;

  // 1. النشر المباشر على فيسبوك صفحة
  if (platforms.includes("facebook")) {
    try {
      const fbPageId = process.env.FACEBOOK_PAGE_ID;
      const fbPageToken = process.env.FACEBOOK_PAGE_TOKEN;

      if (fbPageId && fbPageToken) {
        console.log("[SocialShare] قبل publishToFacebookPage: المقال=", post.id, "الرابط=", postUrl, "الصورة=", imageUrl);
        const res = await publishToFacebookPage({
          message,
          link: postUrl,
          imageUrl: imageUrl || null,
        });
        console.log("[SocialShare] بعد publishToFacebookPage: النتيجة=", JSON.stringify(res));
        logger.info("SocialShare", `Published to Facebook page successfully: ${res.facebookPostId}`);
      } else {
        logger.warn("SocialShare", "FACEBOOK_PAGE_ID / FACEBOOK_PAGE_TOKEN not set, skipping Facebook publish");
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.log("[SocialShare] Error publishToFacebookPage: ", msg);
      logger.error("SocialShare", "Failed to publish to Facebook:", msg);
    }
  }

  // 2. النشر المباشر على إنستغرام
  if (platforms.includes("instagram")) {
    try {
      const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
      const fbPageToken = process.env.FACEBOOK_PAGE_TOKEN;

      if (igUserId && fbPageToken) {
        if (!imageUrl) {
          logger.error("SocialShare", "Instagram requires an image to publish");
        } else if (imageUrl.startsWith("data:")) {
          logger.error("SocialShare", "Instagram requires a public image URL (https), not a base64 data URL (data:image/...;base64). Upload the image first.");
        } else {
          console.log("[SocialShare] Before publishToInstagram: post=", post.id, "url=", postUrl, "image=", imageUrl);
          const res = await publishToInstagram({
            message,
            link: postUrl,
            imageUrl,
          });
          console.log("[SocialShare] After publishToInstagram: result=", JSON.stringify(res));
          if (res.status === "published") {
            logger.info("SocialShare", `Published to Instagram successfully: ${res.externalId}`);
          } else {
            logger.error("SocialShare", `Failed to publish to Instagram: ${res.error}`);
          }
        }
      } else {
        logger.warn("SocialShare", "IG_BUSINESS_ACCOUNT_ID / FACEBOOK_PAGE_TOKEN not set, skipping Instagram publish");
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.log("[SocialShare] Error publishToInstagram: ", msg);
      logger.error("SocialShare", "Failed to publish to Instagram:", msg);
    }
  }

  // 4. النشر المباشر على تيليجرام
  if (platforms.includes("telegram")) {
    try {
      const tgToken = process.env.TELEGRAM_BOT_TOKEN;
      const tgChatId = process.env.TELEGRAM_CHAT_ID;

      if (tgToken && tgChatId) {
        console.log("[SocialShare] قبل publishToTelegram: المقال=", post.id, "الرابط=", postUrl, "الصورة=", imageUrl);
        const res = await publishToTelegram({
          message,
          link: postUrl,
          imageUrl: imageUrl || null,
        });
        console.log("[SocialShare] بعد publishToTelegram: النتيجة=", JSON.stringify(res));
        if (res.status === "published") {
          logger.info("SocialShare", `Published to Telegram successfully: messageId=${res.externalId}`);
        } else {
          logger.error("SocialShare", `Failed to publish to Telegram: ${res.error}`);
        }
      } else {
        logger.warn("SocialShare", "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set, skipping Telegram publish");
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.log("[SocialShare] Error publishToTelegram: ", msg);
      logger.error("SocialShare", "Failed to publish to Telegram:", msg);
    }
  }

  // 3. Webhook كخيار إضافي إذا كان SOCIAL_PUBLISH_WEBHOOK_URL موجوداً
  const webhookUrl = process.env.SOCIAL_PUBLISH_WEBHOOK_URL;
  if (webhookUrl) {
    const payload = {
      postId: post.id,
      title: post.title,
      excerpt: post.excerpt || post.content.replace(/<[^>]*>/g, "").slice(0, 300) + "...",
      url: postUrl,
      imageUrl: imageUrl || null,
      category: post.category,
      createdAt: post.createdAt,
      publishTo: platforms,
    };

    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        logger.error("SocialShare", `Social Publish Webhook returned status ${res.status}: ${res.statusText}`);
      } else {
        logger.info("SocialShare", `Social Publish Webhook sent successfully for platforms: ${platforms.join(", ")}`);
      }
    } catch (error) {
      logger.error("SocialShare", "Failed to send Social Publish Webhook:", error instanceof Error ? error.message : String(error));
    }
  } else if (!process.env.FACEBOOK_PAGE_ID && !process.env.IG_BUSINESS_ACCOUNT_ID) {
    logger.warn("SocialShare", "Neither SOCIAL_PUBLISH_WEBHOOK_URL nor FACEBOOK_PAGE_ID/IG_BUSINESS_ACCOUNT_ID set. Social publishing is skipped.");
  }
}
