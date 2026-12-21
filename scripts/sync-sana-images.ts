import { chromium } from "playwright";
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
        contains: "sananews.sy",
      },
    },
    select: {
      id: true,
      title: true,
      image: true,
    },
    take: 30,
  });

  if (posts.length === 0) {
    console.log("لا توجد مقالات بروابط sananews.sy حالياً.");
    return;
  }

  console.log(`تم العثور على ${posts.length} مقال من سانا. جارٍ التشغيل...`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    extraHTTPHeaders: {
      Referer: "https://sananews.sy/",
      Origin: "https://sananews.sy",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
  });
  const page = await context.newPage();

  // فتح الصفحة الرئيسية مرة واحدة لتهيئة أي كوكيز أو جلسة Cloudflare محتملة
  try {
    await page.goto("https://sananews.sy/", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
  } catch {
    // نكمل حتى لو استغرق الموقع الرئيسي وقتاً طويلاً
  }

  const uploadedCache = new Map<string, string>();
  let uploadedCount = 0;

  for (const post of posts) {
    try {
      if (!post.image) continue;

      // إعادة استخدام الرابط المرفوع إذا كانت الصورة مكررة في مقال آخر
      const cachedUrl = uploadedCache.get(post.image);
      if (cachedUrl) {
        await prisma.post.update({
          where: { id: post.id },
          data: { image: cachedUrl },
        });
        uploadedCount++;
        console.log(`✓ [${uploadedCount}] تمت إعادة استخدام الصورة المرفوعة: ${cachedUrl}`);
        continue;
      }

      const encodedUrl = encodeURI(post.image);
      let buffer: Buffer | null = null;
      let contentType = "image/jpeg";

      // المحاولة 1: عبر request داخل سياق المتصفح مع Referer
      const reqRes = await page.request.get(encodedUrl, {
        headers: {
          Referer: "https://sananews.sy/",
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        timeout: 15000,
      });

      if (reqRes.ok()) {
        contentType = reqRes.headers()["content-type"] || "image/jpeg";
        buffer = await reqRes.body();
      } else {
        // المحاولة 2: فتح الرابط مباشرةً في الصفحة مع Referer
        const pageRes = await page.goto(encodedUrl, {
          referer: "https://sananews.sy/",
          waitUntil: "networkidle",
          timeout: 15000,
        });

        if (pageRes && pageRes.ok()) {
          contentType = pageRes.headers()["content-type"] || "image/jpeg";
          buffer = await pageRes.body();
        } else {
          console.warn(
            `فشل جلب الصورة (${pageRes?.status() ?? reqRes.status()}): ${post.image}`
          );
          continue;
        }
      }

      if (!buffer || !contentType.startsWith("image/")) {
        console.warn(`الرابط ليس صورة (${contentType}): ${post.image}`);
        continue;
      }

      const ext = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
          ? "webp"
          : "jpg";
      const fileName = `sana-${post.id}.${ext}`;

      const blob = await put(`news/${fileName}`, buffer, {
        access: "public",
        contentType,
        addRandomSuffix: true,
      });

      uploadedCache.set(post.image, blob.url);

      await prisma.post.update({
        where: { id: post.id },
        data: { image: blob.url },
      });

      uploadedCount++;
      console.log(`✓ [${uploadedCount}] تم رفع الصورة وحفظها: ${blob.url}`);
    } catch (err: any) {
      console.error(`خطأ مع المقال ${post.id}:`, err.message);
    }
  }

  await browser.close();
  await prisma.$disconnect();
  console.log(`\nاكتملت العملية: تم رفع وتحديث ${uploadedCount} من أصل ${posts.length} صورة.`);
}

main();
