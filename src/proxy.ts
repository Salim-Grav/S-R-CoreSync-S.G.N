import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

/** نطاق الحروف العربية — يُستخدم لعزل المقالات العربية عن مسارات /en و/nl */
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

/**
 * 🚨 العزل اللغوي المطلق (قاعدة صاحب المشروع):
 * مقال عربي (slug عربي) مفتوح عبر `/en/news/...` أو `/nl/news/...` كان يُعرض
 * كنص عربي كامل داخل قوقعة إنجليزية/هولندية. الإصلاح في الصفحة كان ينتج
 * Soft Redirect (‏meta refresh بعد ثانية) لأن `[locale]/loading.tsx` يسبق
 * البث — وهدا يعني 200 للزوارح وفهرسة مكررة. هنا نرجّع 307 حقيقي قبل أي بث.
 */
function languageIsolationRedirect(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  const match = pathname.match(/^\/(en|nl)(\/news\/)(.+)$/);
  if (!match) return null;

  const rawSlug = match[3];
  let decoded = rawSlug;
  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {
    decoded = rawSlug;
  }

  if (!ARABIC_SCRIPT.test(decoded)) return null;

  const url = request.nextUrl.clone();
  url.pathname = `/news/${rawSlug}`;
  return NextResponse.redirect(url, 308);
}

export default function proxy(request: NextRequest) {
  const isolation = languageIsolationRedirect(request);
  if (isolation) return isolation;

  return intlMiddleware(request);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|_vercel|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest|sw.js|offline.html|logo.png|images|uploads|.*\\..*).*)",
  ],
};
