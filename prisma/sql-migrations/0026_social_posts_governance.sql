-- 0018_social_posts_governance.sql
-- إنشاء جدول social_posts لدورة حوكمة النشر الاجتماعي في مكتب الإعلام
-- مسودة ← اعتماد مجلس الإدارة ← نشر موحّد

CREATE TABLE IF NOT EXISTS "social_posts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "image_url" TEXT,
  "video_url" TEXT,
  "platforms" TEXT NOT NULL DEFAULT '[]',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "author_id" TEXT NOT NULL,
  "approved_by_id" TEXT,
  "approved_at" DATETIME,
  "board_note" TEXT,
  "published_at" DATETIME,
  "published_url" TEXT,
  "locale" TEXT NOT NULL DEFAULT 'ar',
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_posts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "social_posts_status_created_at_idx" ON "social_posts"("status", "created_at");
CREATE INDEX IF NOT EXISTS "social_posts_author_id_created_at_idx" ON "social_posts"("author_id", "created_at");
CREATE INDEX IF NOT EXISTS "social_posts_locale_idx" ON "social_posts"("locale");
