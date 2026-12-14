import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin, isEditor } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { guardFeatureApi } from "@/lib/feature-flags";

const bazaarLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 60 * 60_000, name: "bazaar-create" });

// GET - جلب منتجات بازار الأسر المنتجة
export async function GET(req: NextRequest) {
  const flagBlock = await guardFeatureApi("bazaar");
  if (flagBlock) return flagBlock;

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const city = searchParams.get("city");

    const where: any = { isActive: true };

    if (category) where.category = category;
    if (city) where.city = { contains: city };

    const items = await prisma.bazaarItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 100,
    });

    return NextResponse.json({ items });
  } catch (error) {
    logger.error("API/bazaar", "Error fetching bazaar items:", error);
    return NextResponse.json({ error: "Failed to fetch bazaar items" }, { status: 500 });
  }
}

// POST - إضافة منتج جديد للبازار
export async function POST(req: NextRequest) {
  const flagBlock = await guardFeatureApi("bazaar");
  if (flagBlock) return flagBlock;

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await tooManyShared(bazaarLimiter, session.user.id);
    if (limited) return limited;

    const body = await req.json();
    const {
      titleAr, titleNl, titleEn, category, producerName, city, province,
      price, unit, descriptionAr, descriptionNl, descriptionEn,
      whatsapp, delivery, image, badgeAr, badgeNl, badgeEn,
    } = body;

    const parsedPrice = Number(price);
    if (!titleAr || !titleNl || !category || !producerName || !city || !Number.isFinite(parsedPrice) || parsedPrice < 0 || !unit || !whatsapp) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    const role = (session.user as any)?.role;
    const isStaff = isAdmin(role) || isEditor(role);

    const item = await prisma.bazaarItem.create({
      data: {
        titleAr, titleNl, titleEn: titleEn || titleNl,
        category, producerName, city, province: province || city,
        price: parsedPrice, unit,
        descriptionAr, descriptionNl, descriptionEn,
        whatsapp, delivery: Boolean(delivery), image,
        badgeAr, badgeNl, badgeEn,
        isActive: isStaff,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    logger.error("API/bazaar", "Error creating bazaar item:", error);
    return NextResponse.json({ error: "Failed to create bazaar item" }, { status: 500 });
  }
}
