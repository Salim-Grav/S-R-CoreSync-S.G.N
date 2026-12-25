import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publishToFacebookPage } from "@/lib/facebook-publish";
import { notifyAdmins, notifyUser } from "@/lib/notify";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { action, syncToFacebook = true } = await req.json();
    // action: "APPROVE" | "REJECT" | "CHANGES_REQUESTED"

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

    // 3. عند الموافقة: تجهيز رابط المقال والصورة للنشر والمزامنة
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.sy-nl.com";
    const postUrl = `${appUrl}/news/${post.slug || post.id}`;
    const fullImageUrl = post.image
      ? post.image.startsWith("http")
        ? post.image
        : `${appUrl}${post.image}`
      : null;

    let facebookPostId = post.facebookPostId;
    let syncedToFbAt = post.syncedToFbAt;
    let syncError: string | null = null;

    // 4. المزامنة مع فيسبوك (فقط إذا لم يُنشر سابقاً)
    if (syncToFacebook && !facebookPostId) {
      try {
        const fbResult = await publishToFacebookPage({
          message: `${post.title}\n\n${post.excerpt || ""}`.trim(),
          link: postUrl,
          imageUrl: fullImageUrl,
        });
        facebookPostId = fbResult.facebookPostId;
        syncedToFbAt = new Date();
      } catch (err: unknown) {
        syncError =
          err instanceof Error
            ? err.message
            : "فشل غير معروف أثناء المزامنة مع فيسبوك"; // i18n-ignore
      }
    }

    // 5. تحديث قاعدة البيانات بالحالة النهائية وبيانات فيسبوك
    const updatedPost = await prisma.post.update({
      where: { id },
      data: {
        status: "published",
        published: true,
        publishedAt: post.publishedAt || new Date(),
        facebookPostId,
        syncedToFbAt,
        syncError,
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

    if (syncError) {
      await notifyAdmins({
        title: "تعذّرت مزامنة منشور مع فيسبوك", // i18n-ignore
        message: `${post.title} — ${syncError}`,
        link: "/dashboard/v2/approvals",
        push: false,
      });
    }

    return NextResponse.json({
      ok: true,
      post: updatedPost,
      facebookSynced: Boolean(facebookPostId),
      syncError,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "حدث خطأ داخلي في الخادم"; // i18n-ignore
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
