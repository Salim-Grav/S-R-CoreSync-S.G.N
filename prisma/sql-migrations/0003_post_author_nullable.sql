-- 0003_post_author_nullable
--
-- لماذا؟
--   على قاعدة الإنتاج (Turso) كان `Post.authorId` ما زال `TEXT NOT NULL` مع
--   `ON DELETE RESTRICT`، بينما `prisma/schema.prisma` يطلب حقلاً **اختيارياً**
--   مع `ON DELETE SET NULL`. النتيجة:
--     • حذف أي حساب مستخدم له مقالات يفشل (RESTRICT).
--     • أي مقال بلا مؤلف (مزامنة/استيراد) لا يمكن إدخاله.
--   هذا الملف يعيد بناء جدول `Post` ليطابق المخطط.
--
-- سلامة البيانات (مهم):
--   `DROP TABLE "Post"` مع تفعيل مفاتيح أجنبية يُشغّل `ON DELETE CASCADE` على
--   `Comment.postId` و`Favorite.postId` ⇒ كان سيمسح كل التعليقات والمفضلة.
--   لذلك نضع **حارساً** يفشل فوراً (ويُلغى الترحيل كاملاً لأن التنفيذ في batch ذرّي)
--   إذا كان في الجدولين أي صف. أعد الترحيل يدوياً بعد تفريغهما أو راجع المالك.
--
-- idempotent: لا. يُطبَّق مرة واحدة ويُسجَّل في `_sgn_migrations`.

CREATE TABLE "_guard_comments_empty" ("x" INTEGER CHECK (x = 0));
INSERT INTO "_guard_comments_empty" ("x") SELECT COUNT(*) FROM "Comment";

CREATE TABLE "_guard_favorites_empty" ("x" INTEGER CHECK (x = 0));
INSERT INTO "_guard_favorites_empty" ("x") SELECT COUNT(*) FROM "Favorite";

CREATE TABLE "Post_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "slug" TEXT,
    "content" TEXT NOT NULL,
    "excerpt" TEXT,
    "image" TEXT,
    "videoId" TEXT,
    "category" TEXT NOT NULL DEFAULT 'أخبار الجالية',
    "tags" TEXT,
    "source" TEXT DEFAULT 'الجالية السورية في هولندا',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "views" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "membersOnly" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT,
    "province" TEXT,
    "city" TEXT,
    "relatedEventId" TEXT,
    "relatedTaskId" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'ar',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "titleNl" TEXT,
    "titleEn" TEXT,
    "summary" TEXT,
    "sourceKey" TEXT,
    CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "Post_new" (
    "id", "title", "slug", "content", "excerpt", "image", "videoId", "category", "tags",
    "source", "featured", "views", "published", "membersOnly", "authorId", "province", "city",
    "relatedEventId", "relatedTaskId", "locale", "createdAt", "updatedAt", "titleNl", "titleEn",
    "summary", "sourceKey"
)
SELECT
    "id", "title", "slug", "content", "excerpt", "image", "videoId", "category", "tags",
    "source", "featured", "views", "published", "membersOnly", "authorId", "province", "city",
    "relatedEventId", "relatedTaskId", "locale", "createdAt", "updatedAt", "titleNl", "titleEn",
    "summary", "sourceKey"
FROM "Post";

DROP TABLE "Post";

ALTER TABLE "Post_new" RENAME TO "Post";

CREATE UNIQUE INDEX "Post_slug_key" ON "Post"("slug");
CREATE INDEX "Post_published_createdAt_idx" ON "Post"("published", "createdAt");
CREATE INDEX "Post_category_published_createdAt_idx" ON "Post"("category", "published", "createdAt");
CREATE INDEX "Post_source_published_idx" ON "Post"("source", "published");
CREATE INDEX "Post_featured_published_idx" ON "Post"("featured", "published");
CREATE INDEX "Post_locale_published_createdAt_idx" ON "Post"("locale", "published", "createdAt");
CREATE UNIQUE INDEX "Post_sourceKey_locale_key" ON "Post"("sourceKey", "locale");

DROP TABLE "_guard_comments_empty";
DROP TABLE "_guard_favorites_empty";
