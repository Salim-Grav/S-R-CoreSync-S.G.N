export type SocialPlatform =
  | "facebook"
  | "telegram"
  | "instagram"
  | "linkedin"
  | "x"
  | "tiktok";

export interface PlatformPublishPayload {
  message: string;
  link: string;
  imageUrl?: string | null;
}

export interface PlatformPublishResult {
  platform: SocialPlatform;
  status: "published" | "failed" | "manual_ready" | "skipped";
  externalId?: string | null;
  error?: string | null;
}

export async function publishToTelegram(
  payload: PlatformPublishPayload
): Promise<PlatformPublishResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    const missing = !token ? "TELEGRAM_BOT_TOKEN" : "TELEGRAM_CHAT_ID";
    console.log(`[SocialShare][Telegram] متغير البيئة مفقود: ${missing} — تخطي النشر على تيليجرام`);
    return {
      platform: "telegram",
      status: "manual_ready",
      error: "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing",
    };
  }

  const caption = `${payload.message}\n\n${payload.link}`.trim().slice(0, 1024);
  const hasValidImage = Boolean(payload.imageUrl) && !String(payload.imageUrl).startsWith("data:image/");
  const endpoint = hasValidImage
    ? `https://api.telegram.org/bot${token}/sendPhoto`
    : `https://api.telegram.org/bot${token}/sendMessage`;

  const body = hasValidImage
    ? { chat_id: chatId, photo: payload.imageUrl, caption }
    : { chat_id: chatId, text: caption };

  console.log(`[SocialShare][Telegram] إرسال طلب إلى ${endpoint} (الصورة=${hasValidImage ? "موجودة" : "مستبعدة"})`);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    const errorMsg = data?.description || "Telegram publish failed";
    console.error(`[SocialShare][Telegram] فشل النشر على تيليجرام: ${errorMsg}`);
    return {
      platform: "telegram",
      status: "failed",
      error: errorMsg,
    };
  }

  console.log(`[SocialShare][Telegram] تم النشر بنجاح: messageId=${data.result?.message_id}`);
  return {
    platform: "telegram",
    status: "published",
    externalId: String(data.result?.message_id || ""),
  };
}

export async function publishToInstagram(
  payload: PlatformPublishPayload
): Promise<PlatformPublishResult> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = process.env.FACEBOOK_PAGE_TOKEN;

  if (!igUserId || !token) {
    return {
      platform: "instagram",
      status: "manual_ready",
      error: "IG_BUSINESS_ACCOUNT_ID / FACEBOOK_PAGE_TOKEN missing",
    };
  }

  if (!payload.imageUrl) {
    return {
      platform: "instagram",
      status: "manual_ready",
      error: "Instagram requires an image URL",
    };
  }

  // إنستغرام يشترط رابط صورة عام (https) وليس data:image/...;base64
  if (payload.imageUrl.startsWith("data:")) {
    return {
      platform: "instagram",
      status: "failed",
      error: "Instagram requires a public https image URL, not data:image/...;base64. Upload the image first.",
    };
  }

  const caption = `${payload.message}\n\n${payload.link}`.trim().slice(0, 2200);
  const createRes = await fetch(
    `https://graph.facebook.com/v21.0/${igUserId}/media`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image_url: payload.imageUrl,
        caption,
        access_token: token,
      }),
    }
  );
  const createData = await createRes.json();
  if (!createRes.ok || !createData?.id) {
    return {
      platform: "instagram",
      status: "failed",
      error: createData?.error?.message || "Instagram media container failed",
    };
  }

  const publishRes = await fetch(
    `https://graph.facebook.com/v21.0/${igUserId}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: createData.id,
        access_token: token,
      }),
    }
  );
  const publishData = await publishRes.json();
  if (!publishRes.ok || !publishData?.id) {
    return {
      platform: "instagram",
      status: "failed",
      error: publishData?.error?.message || "Instagram publish failed",
    };
  }

  return {
    platform: "instagram",
    status: "published",
    externalId: String(publishData.id),
  };
}

export async function publishToLinkedIn(): Promise<PlatformPublishResult> {
  return {
    platform: "linkedin",
    status: "manual_ready",
    error: "LinkedIn API not configured — download landscape.jpg & copy text",
  };
}

export async function publishToX(): Promise<PlatformPublishResult> {
  return {
    platform: "x",
    status: "manual_ready",
    error: "X API not configured — download landscape.jpg & copy text",
  };
}

export async function publishToTikTok(): Promise<PlatformPublishResult> {
  return {
    platform: "tiktok",
    status: "manual_ready",
    error: "TikTok API not configured — download vertical.jpg & copy text",
  };
}
