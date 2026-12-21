#!/usr/bin/env node
/**
 * scripts/28-migrate-sana-images-to-blob.ts
 *
 * نقل صور المقالات من sananews.sy إلى Vercel Blob وتحديث الروابط في قاعدة البيانات.
 *
 * الاستخدام:
 *   npx tsx scripts/28-migrate-sana-images-to-blob.ts
 *   npm run migrate:sana-images
 */

import "dotenv/config";
import { chromium } from "playwright";
import { put } from "@vercel/blob";
import { prisma } from "./db";

async function main() {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
        console.error("Missing BLOB_READ_WRITE_TOKEN in .env.local");
        process.exit(1);
    }

    // جلب جميع المقالات التي ما زال رابط صورتها يشير إلى sananews.sy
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
        take: 30, // يمكنك زيادة الرقم لاحقاً
    });

    if (posts.length === 0) {
        console.log("لا توجد مقالات بروابط sananews.sy حالياً.");
        return;
    }

    console.log(`تم العثور على ${posts.length} مقال من سانا. جارٍ التشغيل...`);

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
        userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    });
    const page = await context.newPage();

    let uploadedCount = 0;

    for (const post of posts) {
        if (!post.image) {
            console.warn(`تخطي المقال ${post.id}: لا يوجد رابط صورة`);
            continue;
        }

        try {
            const response = await page.goto(post.image, {
                waitUntil: "networkidle",
                timeout: 15000,
            });

            if (!response || !response.ok()) {
                console.warn(`فشل جلب الصورة (${response?.status()}): ${post.image}`);
                continue;
            }

            const contentType = response.headers()["content-type"] || "image/jpeg";
            if (!contentType.startsWith("image/")) {
                console.warn(`الرابط ليس صورة (${contentType}): ${post.image}`);
                continue;
            }

            const buffer = await response.body();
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

            await prisma.post.update({
                where: { id: post.id },
                data: { image: blob.url },
            });

            uploadedCount++;
            console.log(`✓ [${uploadedCount}] تم رفع الصورة وحفظها: ${blob.url}`);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error(`خطأ مع المقال ${post.id}:`, message);
        }
    }

    await browser.close();
    await prisma.$disconnect();
    console.log(`\nاكتملت العملية: تم رفع وتحديث ${uploadedCount} من أصل ${posts.length} صورة.`);
}

main();
