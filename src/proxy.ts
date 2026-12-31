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

/**
 * تحويل نطاق sy-nl.org إلى sy-nl.com بتحويل دائم 301.
 * يحول أي طلب قادم من sy-nl.org أو www.sy-nl.org إلى https://www.sy-nl.com
 * مع الحفاظ على المسار، باستثناء المسارات القديمة التي لها تحويلات صريحة.
 */
function domainRedirect(request: NextRequest): NextResponse | null {
  const host = request.headers.get("host") || "";
  const hostname = host.replace(/:\d+$/, ""); // إزالة المنفذ إذا وجد

  // إذا كان النطاق بالفعل www.sy-nl.com، لا تفعل شيئاً لتجنب الحلقة اللانهائية
  if (hostname === "www.sy-nl.com") return null;

  // إذا كان النطاق sy-nl.org أو www.sy-nl.org، حوّل إلى www.sy-nl.com
  if (hostname === "sy-nl.org" || hostname === "www.sy-nl.org") {
    const { pathname } = request.nextUrl;

    // تحويلات صريحة للمسارات القديمة المؤرشفة في Google
    if (pathname === "/mn-nhn") {
      return NextResponse.redirect("https://www.sy-nl.com/ar/about", 301);
    }

    if (pathname === "/en" || pathname === "/en/") {
      return NextResponse.redirect("https://www.sy-nl.com/en", 301);
    }

    if (pathname.startsWith("/en/")) {
      return NextResponse.redirect(`https://www.sy-nl.com${pathname}`, 301);
    }

    // أي مسار آخر غير معروف → الصفحة الرئيسية
    return NextResponse.redirect("https://www.sy-nl.com", 301);
  }

  return null;
}

export default function proxy(request: NextRequest) {
  // 1. تحويل النطاق أولاً (قبل أي معالجة أخرى)
  const domain = domainRedirect(request);
  if (domain) return domain;

  // 2. العزل اللغوي للمقالات العربية
  const isolation = languageIsolationRedirect(request);
  if (isolation) return isolation;

  return intlMiddleware(request);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|_vercel|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest|sw.js|offline.html|logo.png|images|uploads|.*\\..*).*)",
  ],
};
