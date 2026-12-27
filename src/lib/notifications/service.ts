import { prisma } from "@/lib/db";
import { generateText } from "@/lib/ai/provider";
import { sendPushNotifications, sendPushToUser } from "./push";
import { logger } from "@/lib/logger";

interface SystemNotificationParams {
  type: "event" | "post" | "survey";
  title: string;
  descriptionOrContent?: string;
  link: string;
}

interface AICreatedContent {
  title: string;
  message: string;
}

export async function createSystemNotification({
  type,
  title,
  descriptionOrContent = "",
  link,
}: SystemNotificationParams) {
  let finalTitle = title;
  let finalMessage = "";

  // 1. Fallback defaults depending on type
  if (type === "event") {
    finalTitle = "فعالية جديدة قادمة!"; // i18n-ignore
    finalMessage = title;
  } else if (type === "post") {
    finalTitle = "خبر جديد من الجالية"; // i18n-ignore
    finalMessage = title;
  } else if (type === "survey") {
    finalTitle = "استبيان رأي جديد مشارك"; // i18n-ignore
    finalMessage = title;
  }

  // 2. Try to generate engaging title and body using local AI
  try {
    const typeNames = {
      event: "فعالية جديدة",
      post: "خبر هام",
      survey: "استبيان رأي",
    };

    const prompt = `أنت مسؤول التواصل لجالية "السوريين في هولندا". اكتب عنواناً قصيراً ومثيراً للاهتمام (من 3 إلى 6 كلمات) ووصفاً جذاباً (من 10 إلى 15 كلمة) باللغة العربية للإشعار الخاص بـ [${typeNames[type]}] التالي:
العنوان الأصلي: "${title}"
التفاصيل: "${descriptionOrContent.slice(0, 300)}"

يجب عليك إرجاع الإجابة بصيغة JSON صالحة حصراً كالتالي:
{
  "title": "العنوان المثير للاهتمام هنا",
  "message": "نص الإشعار الجذاب هنا"
}`;

    const aiResponse = await generateText(prompt, "أنت نظام آلي يُرجع فقط كود JSON صالح.", {
      responseFormat: "json",
    });

    if (aiResponse) {
      const parsed: AICreatedContent = JSON.parse(aiResponse.trim());
      if (parsed.title && parsed.message) {
        finalTitle = parsed.title;
        finalMessage = parsed.message;
      }
    }
  } catch (err) {
    logger.warn("Notifications", "AI notification generation failed, using fallback:", err);
  }

  try {
    // 3. Find all users in the system to deliver database notification
    const users = await prisma.user.findMany({
      select: { id: true },
    });

    if (users.length > 0) {
      await prisma.notification.createMany({
        data: users.map((u: { id: string }) => ({
          userId: u.id,
          title: finalTitle,
          message: finalMessage,
          link,
          read: false,
        })),
      });
    }

    // 4. Trigger Expo push notifications for all user devices
    await sendPushNotifications({
      title: finalTitle,
      body: finalMessage,
      data: { link },
    });

    logger.info("Notifications", `Successfully dispatched AI-powered system notification: "${finalTitle}" to ${users.length} users.`);
  } catch (dbErr) {
    logger.error("Notifications", "Failed to save or broadcast system notification:", dbErr);
  }
}

/**
 * إشعار موجه لمستخدم واحد (مستخدم في إسناد المهام ومقترحات العمل)
 */
export async function notifyUser({
  userId,
  title,
  message,
  link,
  type = "task",
}: {
  userId: string;
  title: string;
  message: string;
  link?: string;
  type?: "task" | "proposal" | "report" | "system";
}) {
  try {
    await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        link,
        read: false,
      },
    });

    await sendPushToUser(userId, {
      title,
      body: message,
      data: { link, type },
    });

    logger.info("Notifications", `Notification sent to user ${userId}: "${title}"`);
  } catch (err) {
    logger.error("Notifications", `Failed to notify user ${userId}:`, err);
  }
}

/**
 * إشعار موجه لمديري مكتب تنظيمي معين (Unit) عند ورود مهمة أو مقترح جديد
 */
export async function notifyOfficeManagers({
  unitId,
  title,
  message,
  link,
  type = "task",
}: {
  unitId: string;
  title: string;
  message: string;
  link?: string;
  type?: "task" | "proposal" | "report" | "system";
}) {
  try {
    const assignments = await prisma.unitAssignment.findMany({
      where: { unitId, status: "active" },
      select: { userId: true },
    });

    const userIds = assignments
      .map((a: { userId: string | null }) => a.userId)
      .filter(Boolean) as string[];

    if (userIds.length === 0) {
      logger.warn("Notifications", `No active users found for unit ${unitId}`);
      return;
    }

    await prisma.notification.createMany({
      data: userIds.map((userId: string) => ({
        userId,
        title,
        message,
        link,
        read: false,
      })),
    });

    await Promise.all(
      userIds.map((userId: string) =>
        sendPushToUser(userId, {
          title,
          body: message,
          data: { link, type, unitId },
        })
      )
    );

    logger.info("Notifications", `Office notification sent to ${userIds.length} users in unit ${unitId}: "${title}"`);
  } catch (err) {
    logger.error("Notifications", `Failed to notify office managers for unit ${unitId}:`, err);
  }
}

/**
 * إشعار رئيس مجلس الإدارة والمشرفين عند تقديم مقترح عمل جديد
 */
export async function notifyBoardChairAboutProposal({
  proposalId,
  proposalTitle,
  unitName,
  authorName,
  link,
}: {
  proposalId: string;
  proposalTitle: string;
  unitName: string;
  authorName: string;
  link?: string;
}) {
  try {
    const admins = await prisma.user.findMany({
      where: {
        OR: [{ role: "admin" }, { roleLevel: { lte: 1 } }, { isSystemOwner: true }],
        status: "active",
      },
      select: { id: true },
    });

    if (admins.length === 0) {
      logger.warn("Notifications", "No admin users found for board chair notification");
      return;
    }

    const title = `مقترح عمل جديد للمراجعة: ${proposalTitle}`;
    const message = `تم رفع مقترح عمل جديد من "${unitName}" بواسطة "${authorName}".`;

    await prisma.notification.createMany({
      data: admins.map((u: { id: string }) => ({
        userId: u.id,
        title,
        message,
        link: link || `/dashboard/v2/proposals`,
        read: false,
      })),
    });

    await Promise.all(
      admins.map((u: { id: string }) =>
        sendPushToUser(u.id, {
          title,
          body: message,
          data: { link: link || `/dashboard/v2/proposals`, type: "proposal", proposalId },
        })
      )
    );

    logger.info("Notifications", `Board chair notification sent to ${admins.length} admins: "${title}"`);
  } catch (err) {
    logger.error("Notifications", "Failed to notify board chair about proposal:", err);
  }
}
