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
    const missing = !pageId ? "FACEBOOK_PAGE_ID" : "FACEBOOK_PAGE_TOKEN";
    console.error(`[SocialShare][Facebook] متغير البيئة مفقود: ${missing}`);
    throw new Error(`بيانات ربط فيسبوك (${missing}) غير مضبوطة في Coolify`); // i18n-ignore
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

  console.log(`[SocialShare][Facebook] إرسال طلب إلى ${endpoint} (الصورة=${hasValidImage ? "موجودة" : "مستبعدة"})`);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    const errorMsg = data.error?.message || "Failed to publish to Facebook page";
    const errorCode = data.error?.code || data.error?.error_subcode || "unknown";
    console.error(`[SocialShare][Facebook] Graph API failed: code=${errorCode}, message=${errorMsg}`);
    throw new Error(`Failed to publish to Facebook page (error code: ${errorCode}): ${errorMsg}`); // i18n-ignore
  }

  console.log(`[SocialShare][Facebook] تم النشر بنجاح: postId=${data.id || data.post_id}`);
  return { facebookPostId: data.id || data.post_id };
}
