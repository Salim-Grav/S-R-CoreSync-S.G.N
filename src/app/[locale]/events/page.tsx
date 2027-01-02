import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SITE_URL, siteUrl } from "@/lib/site";
import EventsClient from "./events-client";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "eventsPage" });
  const canonical = siteUrl("/events");

  return {
    metadataBase: new URL(SITE_URL),
    title: t("title"),
    description: t("seoDescription"),
    alternates: {
      canonical,
      languages: {
        ar: siteUrl("/events"),
        en: siteUrl("/en/events"),
        nl: siteUrl("/nl/events"),
        "x-default": siteUrl("/events"),
      },
    },
    openGraph: {
      type: "website",
      title: t("title"),
      description: t("seoDescription"),
      url: canonical,
      siteName: t("title"),
      locale: locale === "ar" ? "ar_EG" : locale === "en" ? "en_US" : "nl_NL",
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("seoDescription"),
    },
  };
}

export default async function EventsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <EventsClient locale={locale} />;
}
