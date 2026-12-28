"use client";

import { useTranslations, useLocale } from "next-intl";
import { relativeTimeKey, relativeTimeParts } from "@/lib/relative-time";
import { localizeCategory } from "@/lib/language-guard";
import { TopBar } from "@/components/home/top-bar";
import { SiteHeader } from "@/components/home/site-header";
import { BreakingNews } from "@/components/home/breaking-news";
import { InstitutionalWelcome } from "@/components/home/institutional-welcome";
import { JannahNewsGrid, type JannahPost } from "@/components/home/jannah-news-grid";
import { EventsAndOffices } from "@/components/home/events-and-offices";
import { MediaCenter } from "@/components/home/media-center";
import { HomeProvinceMap } from "@/components/home/home-province-map";
import { CommunityStats } from "@/components/community-stats";

interface PostData {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  image: string | null;
  videoId: string | null;
  category: string;
  source: string;
  newsCategory?: string;
  isPinned?: boolean;
  sourceLabel?: string | null;
  featured: boolean;
  views: number;
  createdAt: any;
  author: { name: string | null } | null;
}

interface HomePageClientProps {
  posts: PostData[];
  communityPosts?: PostData[];
  syriaPosts?: PostData[];
  generalPosts?: PostData[];
  videoPosts: PostData[];
  /** Server generation timestamp; reused during hydration to avoid a relative-time mismatch. */
  renderedAt: number;
}

export function HomePageClient({
  posts = [],
  communityPosts = [],
  syriaPosts = [],
  generalPosts = [],
  videoPosts,
  renderedAt,
}: HomePageClientProps) {
  const t = useTranslations();
  const locale = useLocale();

  /** تصنيف معروض مترجَماً (لا يظهر التصنيف العربي الخام في /en و/nl). */
  const categoryLabel = (raw: string) => (raw ? localizeCategory(raw, locale) : "");

  // Pure calculation from one fixed reference: SSR and hydration render identical text.
  function timeAgo(date: any) {
    const { unit, count } = relativeTimeParts(date, renderedAt);
    return t(relativeTimeKey(unit), { count });
  }

  /**
   * تحويل المقالات إلى شكل شبكة Jannah مع ضمان عدم التكرار:
   * البلوكات الثلاثة تأخذ مصادر مختلفة أصلاً (community / partner_general / syria)،
   * ومع ذلك نستبعد المعرّفات التي ظهرت في بلوك أعلى حفاظاً على صفر تكرار.
   */
  const seenIds = new Set<string>();
  const toJannah = (list: PostData[]): JannahPost[] => {
    const out: JannahPost[] = [];
    for (const p of list) {
      if (!p.image || !p.image.trim()) continue;
      if (seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      out.push({
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        image: p.image,
        category: p.category,
        source: p.source,
        sourceLabel: p.sourceLabel,
        newsCategory: p.newsCategory,
        isPinned: p.isPinned,
        createdAt: p.createdAt,
      });
    }
    return out;
  };

  const jannahCommunity = toJannah(communityPosts);
  const jannahNetherlands = toJannah(generalPosts);
  const jannahSyria = toJannah(syriaPosts);

  // شريط الأخبار العاجلة لا يعرض ما ظهر أصلاً في شبكة أخبار الجالية/هولندا/سوريا
  const gridSlugs = [...jannahCommunity, ...jannahNetherlands, ...jannahSyria].map((p) => p.slug);
  const gridSlugSet = new Set(gridSlugs);
  const initialTickerItems = posts
    .filter((p) => p.slug && !gridSlugSet.has(p.slug))
    .slice(0, 10)
    .map((p) => ({
      id: p.id,
      title: p.title,
      url: null,
      slug: p.slug,
      category: p.category,
      external: false,
    }));

  const videos = videoPosts.map((p) => ({
    title: p.title,
    cat: categoryLabel(p.category),
    img: p.image,
    time: timeAgo(p.createdAt),
    slug: p.slug,
    videoId: p.videoId || undefined,
  }));

  const isRtl = locale === "ar";

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-background text-foreground">
      <TopBar />
      <SiteHeader />
      <BreakingNews excludeSlugs={gridSlugs} initialItems={initialTickerItems} />

      {/* 1) البطل الترحيبي المؤسسي — رسالة الجالية السورية في هولندا */}
      <InstitutionalWelcome />

      {/* 2) الجالية في أرقام — مباشرة تحت البطل */}
      <CommunityStats />

      {/* 3) شبكة الأخبار غير المتماثلة (Jannah) — أخبار الجالية / هولندا / سوريا بلا أي تكرار */}
      <main className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-6">
        <JannahNewsGrid
          communityPosts={jannahCommunity}
          netherlandsPosts={jannahNetherlands}
          syriaPosts={jannahSyria}
        />
      </main>

      {/* 4) توزع الجالية في مقاطعات هولندا الاثنتي عشرة — مباشرة تحت شبكة الأخبار */}
      <HomeProvinceMap />

      {/* 5) الفعاليات القادمة والمكاتب التنفيذية */}
      <EventsAndOffices />

      {/* 6) المركز الإعلامي ومعرض الصور والفيديو — كتلة داكنة فوق التذييل */}
      <MediaCenter videos={videos} />
    </div>
  );
}
