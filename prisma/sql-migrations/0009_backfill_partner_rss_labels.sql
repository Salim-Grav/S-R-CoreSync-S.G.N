-- 0009_backfill_partner_rss_labels
--
-- إكمال تصنيف مصادر RSS الرياضية والتقنية (nu-sport, techcrunch-tech, arstechnica-tech, wired-tech)
-- كـ partner_general مع مصدرها الاختياري دون المساس بأخبار الجالية.

UPDATE "Post"
SET
  "newsCategory" = 'partner_general',
  "sourceLabel" = CASE
    WHEN "source" = 'nu-sport' THEN 'NU.nl'
    WHEN "source" = 'techcrunch-tech' THEN 'TechCrunch'
    WHEN "source" = 'arstechnica-tech' THEN 'Ars Technica'
    WHEN "source" = 'wired-tech' THEN 'WIRED'
    ELSE "sourceLabel"
  END
WHERE "source" IN ('nu-sport', 'techcrunch-tech', 'arstechnica-tech', 'wired-tech');
