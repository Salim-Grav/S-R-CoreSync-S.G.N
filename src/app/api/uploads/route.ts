import { NextRequest, NextResponse } from "next/server";
import { readdir } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { hasArabicCharacters } from "@/lib/language-guard";
import { logger } from "@/lib/logger";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const locale = url.searchParams.get("locale") || "ar";
    const scopeParam = url.searchParams.get("scope");
    const isAr = locale === "ar";

    let allowAllScope = false;
    if (scopeParam === "all") {
      const sessionUser = await getSessionUser(req).catch(() => null);
      if (sessionUser?.id) {
        if (sessionUser.role === "admin") {
          allowAllScope = true;
        } else {
          const ctx = await getUserAuthContext(sessionUser.id).catch(() => null);
          allowAllScope = Boolean(ctx && (ctx.isSystemOwner || ctx.roleLevel <= 2 || ctx.flags.canApprovePublish));
        }
      }
    }

    const seenUrls = new Set<string>();

    // 1. Get database post images strictly for THIS locale.
    // Public gallery (default / scope=community) shows ONLY community activities (`newsCategory = "community"`)
    // and blocks external partner RSS/news feeds (`partner_general`).
    const posts = await prisma.post.findMany({
      where: {
        published: true,
        locale,
        AND: [{ image: { not: null } }, { image: { not: "" } }],
        ...(allowAllScope ? {} : { newsCategory: "community" }),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        slug: true,
        image: true,
        category: true,
        newsCategory: true,
        createdAt: true,
      },
    });

    const postImages: any[] = [];
    for (const p of posts) {
      if (!p.image || !p.image.trim()) continue;
      if (!allowAllScope && p.newsCategory && p.newsCategory !== "community") continue;

      const normalizedImg = p.image.trim();
      // روابط فيسبوك (fbcdn.net) موقّعة وتنتهي صلاحيتها (HTTP 403)، فلا يمكن عرضها في المعرض.
      if (normalizedImg.includes("fbcdn.net")) continue;
      // Deduplicate: each unique photo must only appear once in gallery
      if (seenUrls.has(normalizedImg)) continue;

      // Strict Language Isolation:
      // Arabic section MUST contain Arabic text.
      // Non-Arabic sections MUST NOT contain Arabic text.
      if (isAr && !hasArabicCharacters(p.title)) continue;
      if (!isAr && hasArabicCharacters(p.title)) continue;

      seenUrls.add(normalizedImg);
      postImages.push({
        url: normalizedImg,
        title: p.title,
        slug: p.slug || p.id,
        category: p.category,
        newsCategory: p.newsCategory,
        createdAt: p.createdAt,
        source: "post",
      });
    }

    // 2. Get static uploads
    let staticImages: any[] = [];
    try {
      const dir = path.join(process.cwd(), "public", "uploads");
      const files = await readdir(dir);
      staticImages = files
        .filter(f => /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(f))
        .filter(f => !seenUrls.has(`/uploads/${f}`))
        .map(f => {
          seenUrls.add(`/uploads/${f}`);
          return {
            url: `/uploads/${f}`,
            title: isAr ? "صورة مرفوعة للجالية" : f.split(".")[0].replace(/[-_]/g, " "),
            source: "upload",
          };
        });
    } catch (e) {
      logger.warn("API/uploads", "Could not read public/uploads directory:", e);
    }

    // Return deduplicated, locale-pure images
    return NextResponse.json([...postImages, ...staticImages]);
  } catch (error) {
    logger.error("API/uploads", "error:", error);
    return NextResponse.json([]);
  }
}
