import { prisma } from "@/lib/db";

interface NotifyPayload {
  userId: string;
  title: string;
  message?: string;
  link?: string;
  push?: boolean;
}

/**
 * إرسال إشعار موحّد لمستخدم واحد:
 * 1) حفظه في جدول Notification ليظهر في جرس الويب.
 * 2) إرسال Push Notification عبر Expo إن وُجد token للمستخدم وكان push = true.
 */
export async function notifyUser({
  userId,
  title,
  message,
  link,
  push = true,
}: NotifyPayload) {
  try {
    const notification = await prisma.notification.create({
      data: {
        userId,
        title,
        message: message || null,
        link: link || null,
      },
    });

    if (push) {
      const tokens = await prisma.pushToken.findMany({
        where: { userId },
        select: { token: true },
      });

      const expoMessages = tokens
        .map((t) => t.token)
        .filter((t) => t && t.startsWith("ExponentPushToken["))
        .map((to) => ({
          to,
          sound: "default",
          title,
          body: message || title,
          data: link ? { link } : undefined,
        }));

      if (expoMessages.length > 0) {
        await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(expoMessages),
        }).catch(() => {});
      }
    }

    return notification;
  } catch {
    return null;
  }
}

/**
 * إرسال إشعار موحّد لجميع المدراء النشطين.
 */
export async function notifyAdmins({
  title,
  message,
  link,
  push = true,
}: Omit<NotifyPayload, "userId">) {
  try {
    const admins = await prisma.user.findMany({
      where: {
        role: { in: ["admin", "owner", "superadmin"] },
        status: "active",
      },
      select: { id: true },
    });

    await Promise.all(
      admins.map((admin) =>
        notifyUser({
          userId: admin.id,
          title,
          message,
          link,
          push,
        })
      )
    );
  } catch {
    // لا نُفشل العملية الأساسية بسبب خطأ في الإشعارات
  }
}
