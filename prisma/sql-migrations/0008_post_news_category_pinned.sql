-- 0008_post_news_category_pinned
--
-- إضافة تصنيف أخبار الجالية مقابل المصادر العامة/الشريكة (newsCategory)،
-- واسم المصدر الاختياري غير المفروض على واجهة الجالية (sourceLabel)،
-- وخيار تثبيت أهم أخبار الجالية في المقدمة (isPinned).

ALTER TABLE "Post" ADD COLUMN "newsCategory" TEXT NOT NULL DEFAULT 'community';
ALTER TABLE "Post" ADD COLUMN "isPinned" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Post" ADD COLUMN "sourceLabel" TEXT;

CREATE INDEX IF NOT EXISTS "Post_newsCategory_isPinned_published_createdAt_idx"
  ON "Post"("newsCategory", "isPinned", "published", "createdAt");

-- تصنيف المصادر الإخبارية العامة/الشريكة المزّامنة تلقائياً مع إبقاء أخبار الجالية دون فرض اسم مصدر
UPDATE "Post"
SET
  "newsCategory" = 'partner_general',
  "sourceLabel" = CASE
    WHEN "source" = 'nos-netherlands' THEN 'NOS Nieuws'
    WHEN "source" LIKE 'euronews-%' THEN 'Euronews'
    WHEN "source" = 'tweakers-tech' THEN 'Tweakers'
    WHEN "source" = 'nu-tech' THEN 'NU.nl'
    ELSE "sourceLabel"
  END
WHERE "source" IN ('nos-netherlands', 'euronews-europe', 'euronews-business', 'euronews-culture', 'tweakers-tech', 'nu-tech');
