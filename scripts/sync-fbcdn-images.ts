import { put } from "@vercel/blob";
import { prisma } from "../src/lib/db";

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("Missing BLOB_READ_WRITE_TOKEN in .env.local");
    process.exit(1);
  }

  const posts = await prisma.post.findMany({
    where: {
      image: {
        contains: "fbcdn.net",
      },
    },
    select: {
      id: true,
      title: true,
      image: true,
    },
    take: 150,
  });

  if (posts.length === 0) {
    console.log("لا توجد مقالات بروابط fbcdn.net حالياً.");
    return;
  }

  console.log(`تم العثور على ${posts.length} مقال بروابط fbcdn.net. جارٍ الترحيل...`);

  const uploadedCache = new Map<string, string>();
  let uploadedCount = 0;
  let failedCount = 0;

  for (const post of posts) {
    const imgUrl = post.image;
    if (!imgUrl) continue;

    try {
      const cachedUrl = uploadedCache.get(imgUrl);
      if (cachedUrl) {
        await prisma.post.update({
          where: { id: post.id },
          data: { image: cachedUrl },
        });
        uploadedCount++;
        console.log(`✓ [${uploadedCount}] تمت إعادة استخدام الصورة: ${cachedUrl}`);
        continue;
      }

      const res = await fetch(imgUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        failedCount++;
        console.warn(`✕ فشل التحميل (${res.status}) للمقال ${post.id} — ربما انتهت صلاحية الرابط.`);
        continue;
      }

      const contentType = res.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        failedCount++;
        console.warn(`✕ الرابط ليس صورة (${contentType}) للمقال ${post.id}`);
        continue;
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
      const fileName = `fb-${post.id}.${ext}`;

      const blob = await put(`news/${fileName}`, buffer, {
        access: "public",
        contentType,
        addRandomSuffix: true,
      });

      uploadedCache.set(imgUrl, blob.url);

      await prisma.post.update({
        where: { id: post.id },
        data: { image: blob.url },
      });

      uploadedCount++;
      console.log(`✓ [${uploadedCount}] تم رفع الصورة وحفظها: ${blob.url}`);
    } catch (err: any) {
      failedCount++;
      console.error(`✕ خطأ مع المقال ${post.id}:`, err.message);
    }
  }

  await prisma.$disconnect();
  console.log(`\nاكتملت العملية: تم ترحيل ${uploadedCount} صورة | تعذّر تحميل ${failedCount} صورة (من أصل ${posts.length}).`);
}

main();
