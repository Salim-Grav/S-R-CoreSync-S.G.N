"use client";

import { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { Clock, Newspaper, ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/lib/date";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { localizeAuthor } from "@/lib/author-name";
import { resolveImage } from "@/lib/image-fallback";
import SafeImage from "@/components/ui/safe-image";

interface Post {
  id: string;
  title: string;
  excerpt: string;
  image: string;
  category: string;
  createdAt: string;
  slug: string;
  author?: { name: string };
  content: string;
}

/** الفئة الخاملة في قاعدة Post عربية لكل اللغات — الفلترة تتم بالاسم العربي دائماً */
const TECH_CATEGORY = "\u062a\u0643\u0646\u0648\u0644\u0648\u062c\u064a\u0627";

export default function TechnologyNews() {
  const t = useTranslations("newsCategory");
  const tc = useTranslations("categories");
  const th = useTranslations("common");
  const locale = useLocale();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/news?category=${encodeURIComponent(TECH_CATEGORY)}&limit=100&locale=${locale}`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => {
        setPosts(data.posts || []);
        setLoading(false);
      })
      .catch(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [locale]);

  const dir = locale === "ar" ? "rtl" : "ltr";

  if (loading) {
    return (
      <div dir={dir} className="flex justify-center py-20">
        <div className="animate-spin w-8 h-8 border-4 border-[#1a5632] border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div dir={dir}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link href="/" className="text-sm text-[#1a5632] hover:underline flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3 h-3" /> {th("backToHome")}
          </Link>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-[#1a5632]" /> {tc("tech")}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {t("countPrefix", { count: formatLocalizedDigits(posts.length, locale) })}
          </p>
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="text-center py-16">
          <Newspaper className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">{t("empty")}</p>
          <Link href="/news" className="text-[#1a5632] hover:underline text-sm mt-2 inline-block">
            {t("browseAll")}
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {posts.map((p) => (
            <Link key={p.id} href={`/news/${p.slug || p.id}`} className="bg-white rounded-xl overflow-hidden border hover:shadow-md transition-shadow group">
              <div className="overflow-hidden">
                <SafeImage
                  src={resolveImage(p.image, p.title, p.category)}
                  alt=""
                  fallbackSrc={resolveImage(null, p.title, p.category)}
                  width={640}
                  height={360}
                  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 360px"
                  className="w-full aspect-video object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-4">
                <span className="bg-[#1a5632]/10 text-[#1a5632] text-xs font-bold px-2 py-0.5 rounded">
                  {formatLocalizedDigits(p.category, locale)}
                </span>
                <h3 className="font-bold text-gray-900 mt-2 mb-1 line-clamp-2 leading-snug">
                  {formatLocalizedDigits(p.title, locale)}
                </h3>
                {p.excerpt && <p className="text-sm text-gray-500 line-clamp-2">{formatLocalizedDigits(p.excerpt, locale)}</p>}
                <div className="flex items-center gap-2 mt-3 text-xs text-gray-400">
                  <Clock className="w-3 h-3" />
                  <span>{formatDate(p.createdAt, locale)}</span>
                  {p.author?.name && <><span>•</span><span>{localizeAuthor(p.author.name, locale)}</span></>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
