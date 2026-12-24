import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { SiteFooter } from "@/components/home/site-footer";
import { LocaleSync } from "@/components/locale-sync";
import { ChatWidget } from "@/components/chat-widget";
import { NotificationToaster } from "@/components/notification-toaster";
import { RouteProgress } from "@/components/route-progress";
import { ScrollProgressBar } from "@/components/ui/scroll-progress";
import AnnouncementBar from "@/components/announcement-bar";
import { SITE_URL, siteUrl } from "@/lib/site";

const openGraphLocales: Record<string, string> = {
  ar: "ar_AR",
  nl: "nl_NL",
  en: "en_US",
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site");
  const locale = await getLocale();
  const ogLocale = openGraphLocales[locale] || "ar_AR";
  const title = t("title");
  const description = t("description");

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s | ${title}` },
    description,
    keywords: t("keywords").split(","),
    openGraph: {
      type: "website",
      locale: ogLocale,
      siteName: title,
      title,
      description,
      url: SITE_URL,
    },
    twitter: { card: "summary_large_image", title, description },
    icons: { icon: "/logo.png", apple: "/logo.png" },
    alternates: {
      canonical: SITE_URL,
      languages: {
        ar: SITE_URL,
        en: siteUrl("/en"),
        nl: siteUrl("/nl"),
        "x-default": SITE_URL,
      },
    },
    robots: { index: true, follow: true },
    appleWebApp: { capable: true, statusBarStyle: "default", title: t("shortTitle") },
  };
}

export default async function LocaleLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();

  return (
    <NextIntlClientProvider locale={locale}>
      <div data-locale={locale} className="contents">
        <RouteProgress />
        <ScrollProgressBar />
        <LocaleSync />
        <AnnouncementBar />
        {children}
        <SiteFooter />
        <ChatWidget />
        <NotificationToaster />
      </div>
    </NextIntlClientProvider>
  );
}

