import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SITE_URL, siteUrl } from "@/lib/site";
import NewsClient from "./news-client";

interface Props {
  params: Promise<{ locale: string }>;
}

/** مسار صفحة الأخبار حسب اللغة (العربية بلا بادئة لأن localePrefix=as-needed). */
function newsPath(locale: string): string {
  return locale === "ar" ? "/news" : `/${locale}/news`;
}

/**
 * كانت الصفحة كلها عميلاً ("use client") فلا تُصدَّر لها أي بيانات وصفية
 * ولا رابط قانوني — وهذا يضعف الفهرسة والمشاركة. الآن الغلاف خادمي
 * (metadata + canonical + hreflang) والقائمة تبقى تفاعلية في مكوّن عميل.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "newsPage" });
  const canonical = siteUrl(newsPath(locale));

  return {
    metadataBase: new URL(SITE_URL),
    title: t("seoTitle"),
    description: t("seoDescription"),
    alternates: {
      canonical,
      languages: {
        ar: siteUrl("/news"),
        en: siteUrl("/en/news"),
        nl: siteUrl("/nl/news"),
        "x-default": siteUrl("/news"),
      },
    },
    openGraph: {
      type: "website",
      title: t("seoTitle"),
      description: t("seoDescription"),
      url: canonical,
      siteName: t("seoTitle"),
      locale,
    },
    twitter: {
      card: "summary_large_image",
      title: t("seoTitle"),
      description: t("seoDescription"),
    },
  };
}

export default function NewsPage() {
  return <NewsClient />;
}
