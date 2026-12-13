-- 0005_marketplace_item
--
-- لماذا؟
--   جدول MarketplaceItem موجود في prisma/schema.prisma لكنه لم يُنشأ في قاعدة Turso،
--   مما يسبّب 500 في /api/marketplace.
--   استخدام IF NOT EXISTS يضمن أمان إعادة التنفيذ على المحلي وTurso.

CREATE TABLE IF NOT EXISTS "MarketplaceItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "titleNl" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priceAr" TEXT NOT NULL,
    "priceNl" TEXT NOT NULL,
    "isFree" BOOLEAN NOT NULL DEFAULT false,
    "city" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "conditionAr" TEXT,
    "conditionNl" TEXT,
    "image" TEXT,
    "descriptionAr" TEXT,
    "descriptionNl" TEXT,
    "descriptionEn" TEXT,
    "sellerName" TEXT NOT NULL,
    "sellerPhone" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "views" INTEGER NOT NULL DEFAULT 0,
    "authorId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE INDEX IF NOT EXISTS "MarketplaceItem_type_isActive_idx" ON "MarketplaceItem"("type", "isActive");
CREATE INDEX IF NOT EXISTS "MarketplaceItem_category_isActive_idx" ON "MarketplaceItem"("category", "isActive");
CREATE INDEX IF NOT EXISTS "MarketplaceItem_province_isActive_idx" ON "MarketplaceItem"("province", "isActive");
CREATE INDEX IF NOT EXISTS "MarketplaceItem_city_isActive_idx" ON "MarketplaceItem"("city", "isActive");
CREATE INDEX IF NOT EXISTS "MarketplaceItem_isFree_isActive_idx" ON "MarketplaceItem"("isFree", "isActive");
