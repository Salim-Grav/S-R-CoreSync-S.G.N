import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SITE_URL, siteUrl } from "@/lib/site";
import DonateClient from "./donate-client";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "donate" });
  const canonical = siteUrl("/donate");

  return {
    metadataBase: new URL(SITE_URL),
    title: t("title"),
    description: t("seoDescription"),
    alternates: {
      canonical,
      languages: {
        ar: siteUrl("/donate"),
        en: siteUrl("/en/donate"),
        nl: siteUrl("/nl/donate"),
        "x-default": siteUrl("/donate"),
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

export default async function DonatePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <DonateClient locale={locale} />;
}
