export async function publishToFacebookPage({
  message,
  link,
  imageUrl,
}: {
  message: string;
  link: string;
  imageUrl?: string | null;
}) {
  const pageId = process.env.FACEBOOK_PAGE_ID;
  const pageToken = process.env.FACEBOOK_PAGE_TOKEN;

  if (!pageId || !pageToken) {
    throw new Error("بيانات ربط فيسبوك (FACEBOOK_PAGE_ID / FACEBOOK_PAGE_TOKEN) غير مضبوطة في Coolify"); // i18n-ignore
  }

  // تجاهل الصورة إذا كانت فارغة أو رابط بيانات (data:image/) لتفادي خطأ Graph API (#100)
  const hasValidImage = Boolean(imageUrl) && !String(imageUrl).startsWith("data:image/");

  // إذا وُجدت صورة صالحة، ننشر كصورة مع نص ورابط (أعلى تفاعلاً على فيسبوك)
  const endpoint = hasValidImage
    ? `https://graph.facebook.com/v21.0/${pageId}/photos`
    : `https://graph.facebook.com/v21.0/${pageId}/feed`;

  const body = hasValidImage
    ? { url: imageUrl, caption: `${message}\n\n${link}`, access_token: pageToken }
    : { message, link, access_token: pageToken };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "فشل النشر على صفحة فيسبوك"); // i18n-ignore
  }

  return { facebookPostId: data.id || data.post_id };
}
