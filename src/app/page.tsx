/**
 * Root `/` is rewritten by `src/proxy.ts` (next-intl middleware, defaultLocale = "ar",
 * localePrefix = "as-needed") to `/[locale]`, so the real homepage lives in
 * `src/app/[locale]/page.tsx` and its layout (TopBar → SiteHeader) in
 * `src/app/[locale]/home-page-client.tsx`:
 * 1) InstitutionalWelcome  2) CommunityStats  3) JannahNewsGrid (community / netherlands / syria)
 * 4) HomeProvinceMap  5) EventsAndOffices  6) MediaCenter (dark) — all inside `[locale]/layout.tsx`
 * (NextIntlClientProvider + footer + floating ChatWidget).
 * Rendering that tree here would run outside the intl provider and lose the locale layout.
 */
export default function RootPage() {
  return null;
}
