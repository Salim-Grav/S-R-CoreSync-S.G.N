import type { Metadata } from "next";
import { Almarai } from "next/font/google";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import AuthProvider from "@/components/auth-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { PWARegister } from "@/components/pwa-register";
import { SITE_URL, siteUrl } from "@/lib/site";
import "./globals.css";

const almarai = Almarai({
  variable: "--font-almarai",
  subsets: ["arabic"],
  weight: ["300", "400", "700", "800"],
});

const LOCALES = ["ar", "en", "nl"] as const;

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a5632",
};

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value || "ar";
  const t = await getTranslations({ locale, namespace: "site" });

  const canonical = siteUrl("/");
  const logo = siteUrl("/logo.png");

  const alternatesLanguages: Record<string, string> = {};
  for (const l of LOCALES) {
    alternatesLanguages[l] = siteUrl(l === "ar" ? "/" : `/${l}/`);
  }
  alternatesLanguages["x-default"] = siteUrl("/");

  return {
    metadataBase: new URL(SITE_URL),
    title: t("title"),
    description: t("description"),
    keywords: t("keywords"),
    authors: [{ name: "Syrian Community in the Netherlands", url: SITE_URL }],
    creator: "Syrian Community in the Netherlands",
    publisher: "Syrian Community in the Netherlands",
    robots: { index: true, follow: true },
    alternates: {
      canonical,
      languages: alternatesLanguages,
    },
    openGraph: {
      type: "website",
      title: t("title"),
      description: t("description"),
      url: canonical,
      siteName: t("title"),
      locale: locale === "ar" ? "ar_EG" : locale === "en" ? "en_US" : "nl_NL",
      alternateLocale: LOCALES.filter((l) => l !== locale),
      images: [
        {
          url: logo,
          width: 512,
          height: 512,
          alt: t("title"),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: [logo],
    },
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, statusBarStyle: "default", title: "SY-NL" },
  };
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Syrian Community in the Netherlands", template: "%s" },
  description: "Syrian Community in the Netherlands — Platform for Syrian expats in the Netherlands",
  icons: { icon: "/logo.png", apple: "/logo.png" },
  alternates: { canonical: SITE_URL },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "SY-NL" },
  authors: [{ name: "Syrian Community in the Netherlands", url: SITE_URL }],
  creator: "Syrian Community in the Netherlands",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value || "ar";
  const dir = locale === "ar" ? "rtl" : "ltr";
  const t = await getTranslations({ locale, namespace: "site" });

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: t("title"),
    url: SITE_URL,
    logo: siteUrl("/logo.png"),
    description: t("description"),
    address: {
      "@type": "PostalAddress",
      addressCountry: "NL",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer service",
        availableLanguage: [locale, "en", "nl"],
      },
    ],
    sameAs: [],
  };

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <body className={`${almarai.variable} font-sans antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <PWARegister />
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
