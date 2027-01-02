import type { Metadata } from "next";
import { HomePageClient } from "./home-page-client";
import { loadHomeData } from "@/lib/home-data";
import { getTranslations } from "next-intl/server";
import { SITE_URL, siteUrl } from "@/lib/site";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  const canonical = siteUrl("/");

  return {
    metadataBase: new URL(SITE_URL),
    title: t("seoTitle"),
    description: t("seoDescription"),
    alternates: {
      canonical,
      languages: {
        ar: siteUrl("/"),
        en: siteUrl("/en/"),
        nl: siteUrl("/nl/"),
        "x-default": siteUrl("/"),
      },
    },
    openGraph: {
      type: "website",
      title: t("seoTitle"),
      description: t("seoDescription"),
      url: canonical,
      siteName: t("seoTitle"),
      locale: locale === "ar" ? "ar_EG" : locale === "en" ? "en_US" : "nl_NL",
    },
    twitter: {
      card: "summary_large_image",
      title: t("seoTitle"),
      description: t("seoDescription"),
    },
  };
}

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
