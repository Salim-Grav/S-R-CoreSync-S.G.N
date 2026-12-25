import { HomePageClient } from "./home-page-client";
import { loadHomeData } from "@/lib/home-data";

export const revalidate = 300;

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const { communityPosts, syriaPosts, generalPosts, videoPosts, posts, renderedAt } =
    await loadHomeData(locale);

  return (
    <HomePageClient
      posts={posts}
      communityPosts={communityPosts}
      syriaPosts={syriaPosts}
      generalPosts={generalPosts}
      videoPosts={videoPosts}
      renderedAt={renderedAt}
    />
  );
}
