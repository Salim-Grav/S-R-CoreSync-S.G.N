import { chromium } from "playwright";
import { put } from "@vercel/blob";
import { prisma } from "../src/lib/db";

function extractSourceUrl(tags: string | null): string | null {
  if (!tags) return null;
  const match = tags.match(/__source:sana-syria:(https?:\/\/[^\s,]+)/);
  return match ? match[1] : null;
}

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
      tags: true,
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
  });
  const page = await context.newPage();

  const uploadedCache = new Map<string, string>();
  let uploadedCount = 0;

  for (const post of posts) {
    try {
      const sourceUrl = extractSourceUrl(post.tags);
      if (!sourceUrl) {
        console.warn(`لا يوجد رابط مصدر في tags للمقال ${post.id}`);
        continue;
      }

      console.log(`جارٍ فتح المقال: ${sourceUrl}`);
      await page.goto(sourceUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForTimeout(1000);

      // جلب رابط الصورة الجديدة من og:image أو twitter:image أو أول صورة رئيسية
      const newImageUrl = await page.evaluate(() => {
        const og = document.querySelector('meta[property="og:image"]')?.getAttribute("content");
        if (og) return og;
        const tw = document.querySelector('meta[name="twitter:image"]')?.getAttribute("content");
        if (tw) return tw;
        const img =
          document.querySelector("article img") ||
          document.querySelector(".wp-post-image") ||
          document.querySelector("main img");
        return img ? img.getAttribute("src") : null;
      });

      if (!newImageUrl) {
        console.warn(`لم يتم العثور على صورة داخل صفحة المقال: ${sourceUrl}`);
        continue;
      }

      const fullImgUrl = new URL(newImageUrl, sourceUrl).href;

      // إعادة استخدام الرابط إذا كانت نفس الصورة مرفوعة مسبقاً
      const cachedUrl = uploadedCache.get(fullImgUrl);
      if (cachedUrl) {
        await prisma.post.update({
          where: { id: post.id },
          data: { image: cachedUrl },
        });
        uploadedCount++;
        console.log(`✓ [${uploadedCount}] تمت إعادة استخدام الصورة المرفوعة: ${cachedUrl}`);
        continue;
      }

      // تحميل الصورة من داخل نفس سياق المتصفح
      const res = await page.request.get(fullImgUrl, {
        headers: {
          Referer: sourceUrl,
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        timeout: 20000,
      });

      if (!res.ok()) {
        console.warn(`فشل تحميل الصورة (${res.status()}): ${fullImgUrl}`);
        continue;
      }

      const contentType = res.headers()["content-type"] || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        console.warn(`الرابط ليس صورة (${contentType}): ${fullImgUrl}`);
        continue;
      }

      const buffer = await res.body();
      const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
      const fileName = `sana-${post.id}.${ext}`;

      const blob = await put(`news/${fileName}`, buffer, {
        access: "public",
        contentType,
        addRandomSuffix: true,
      });

      uploadedCache.set(fullImgUrl, blob.url);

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
