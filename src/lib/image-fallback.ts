/**
 * ملف مشترك للصور الاحتياطية (placeholders)
 * SVG محلي خفيف الوزن لا يعتمد على شبكة خارجية
 */
import type { SyntheticEvent } from "react";
import { isGenericImageUrl } from "./post-dedup";
import { isMediaProxyAllowedUrl } from "./media-allowlist";

/** Helper to wrap text in SVG placeholders */
function splitTextIntoLines(text: string, maxCharPerLine: number = 30): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    if ((currentLine + " " + word).trim().length > maxCharPerLine) {
      if (currentLine) lines.push(currentLine.trim());
      currentLine = word;
    } else {
      currentLine = currentLine + " " + word;
    }
  }
  if (currentLine) lines.push(currentLine.trim());
  return lines;
}

/** Generates a premium, dynamic branded SVG background as a placeholder */
export function getPremiumPlaceholder(title?: string | null, category?: string | null): string {
  // لا نكتب أي نص ثابت هنا: التصنيف قد يصل غير مترجم من قاعدة البيانات،
  // فيظهر عربياً داخل صفحات /en و /nl. نستخدمه للألوان فقط، والنص المعروض
  // هو عنوان المقال المُفلتر لغوياً.
  const cat = category || "";
  const cleanTitle = title ? title.trim() : "";
  const lines = cleanTitle ? splitTextIntoLines(cleanTitle, 35).slice(0, 3) : [];
  const direction = /[\u0600-\u06FF]/.test(cleanTitle) ? "rtl" : "ltr";

  // Decide colors based on category to make them look distinct and premium
  let fromColor = "#113d22";
  let toColor = "#1a5632";
  let accentColor = "#c8a84e";

  const lowerCat = cat.toLowerCase();
  if (lowerCat.includes("هولندا")) {
    fromColor = "#0d2b18";
    toColor = "#113d22";
    accentColor = "#c8a84e";
  } else if (lowerCat.includes("أوروبا")) {
    fromColor = "#0b2545";
    toColor = "#134074";
    accentColor = "#8da9c4";
  } else if (lowerCat.includes("ثقاف") || lowerCat.includes("رمضان") || lowerCat.includes("عيد") || lowerCat.includes("فن")) {
    fromColor = "#451a03";
    toColor = "#78350f";
    accentColor = "#fde047";
  } else if (lowerCat.includes("اقتصاد") || lowerCat.includes("مال")) {
    fromColor = "#111827";
    toColor = "#374151";
    accentColor = "#fbbf24";
  } else if (lowerCat.includes("فيديو") || lowerCat.includes("يوتيوب")) {
    fromColor = "#450a0a";
    toColor = "#991b1b";
    accentColor = "#fca5a5";
  } else if (lowerCat.includes("رياضة")) {
    fromColor = "#064e3b";
    toColor = "#047857";
    accentColor = "#a7f3d0";
  }

  const svgTextLines = lines.map((line, index) => {
    // Render text lines starting from y = 115, spaced by 26px
    const yPos = 115 + index * 26;
    // Escape XML special characters
    const escapedLine = line
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
    return `<text x="200" y="${yPos}" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" text-anchor="middle" direction="${direction}">${escapedLine}</text>`;
  }).join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240">
    <defs>
      <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:${fromColor};stop-opacity:1" />
        <stop offset="100%" style="stop-color:${toColor};stop-opacity:1" />
      </linearGradient>
      <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="white" stroke-width="0.5" stroke-opacity="0.05" />
      </pattern>
    </defs>
    
    <!-- Background -->
    <rect width="400" height="240" fill="url(#grad)" />
    <rect width="400" height="240" fill="url(#grid)" />
    
    <!-- Decorative Circle Ornaments -->
    <circle cx="360" cy="40" r="80" fill="white" opacity="0.03" />
    <circle cx="40" cy="200" r="60" fill="${accentColor}" opacity="0.04" />
    
    <!-- Glassmorphic Card Frame -->
    <rect x="15" y="15" width="370" height="210" rx="16" fill="white" fill-opacity="0.02" stroke="white" stroke-opacity="0.08" stroke-width="1.2" />
    
    <!-- Branded Emblem Icon (renders cleanly even when title is omitted in PNG) -->
    <g transform="translate(184, 34)" opacity="${lines.length === 0 ? "0.75" : "0.45"}">
      <rect x="0" y="0" width="32" height="24" rx="5" fill="none" stroke="${accentColor}" stroke-width="1.8" />
      <line x1="6" y1="7" x2="20" y2="7" stroke="${accentColor}" stroke-width="1.8" stroke-linecap="round" />
      <line x1="6" y1="12" x2="26" y2="12" stroke="white" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round" />
      <line x1="6" y1="17" x2="22" y2="17" stroke="white" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round" />
    </g>

    <!-- Dynamic Title text lines (locale-filtered, no fixed strings) -->
    ${svgTextLines}
    
    <!-- Bottom Monogram/Watermark -->
    <text x="200" y="${lines.length === 0 ? "135" : "195"}" fill="white" fill-opacity="${lines.length === 0 ? "0.75" : "0.25"}" font-family="system-ui, -apple-system, sans-serif" font-size="${lines.length === 0 ? "13" : "9"}" font-weight="700" letter-spacing="2" text-anchor="middle">SGN • SY-NL.ORG</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const CATEGORY_EDITORIAL_IMAGES: Record<string, string> = {
  law: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1200&q=80", // العدالة والمحاكم والقوانين
  netherlands: "https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&w=1200&q=80", // قنوات هولندا ومبانيها
  community: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80", // تجمع وترابط الجالية
  culture: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80", // الفعاليات والأنشطة الثقافية
  economy: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80", // المال والأعمال
  islamic: "https://images.unsplash.com/photo-1564769625905-50e93615e769?auto=format&fit=crop&w=1200&q=80", // الحج والمناسبات الإسلامية
  sports: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80", // الرياضة والبطولات
  health: "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1200&q=80", // الصحة والطب
  education: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80", // التعليم والطلاب
  europe: "https://images.unsplash.com/photo-1491557345352-5929e343eb89?auto=format&fit=crop&w=1200&q=80", // أوروبا وبروكسل
  general: "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=1200&q=80", // صحافة وأخبار عامة
};

/** deterministic djb2-style string hash */
function strHash(s: string): number {
  let hash = 5381;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 33) ^ s.charCodeAt(i);
  }
  return hash;
}

/** pool of high-resolution Unsplash editorial/news photos (no fixed Arabic text) */
const EDITORIAL_FALLBACK_POOL: string[] = [
  "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=1200&q=80", // journalism / newsroom
  "https://images.unsplash.com/photo-1491557345352-5929e343eb89?auto=format&fit=crop&w=1200&q=80", // europe / diplomacy
  "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1200&q=80", // law / courts
  "https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&w=1200&q=80", // netherlands / cityscape
  "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80", // community / gathering
  "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80", // culture / events
  "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80", // economy / business
  "https://images.unsplash.com/photo-1564769625905-50e93615e769?auto=format&fit=crop&w=1200&q=80", // islamic / pilgrimage
  "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80", // sports
  "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1200&q=80", // health / medicine
  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80", // education / students
  "https://images.unsplash.com/photo-1507679799987-c7377957353c?auto=format&fit=crop&w=1200&q=80", // technology / devices
];

export function getEditorialFallback(title?: string | null, category?: string | null): string {
  const key = (title || category || "").trim();
  const index = Math.abs(strHash(key)) % EDITORIAL_FALLBACK_POOL.length;
  return EDITORIAL_FALLBACK_POOL[index];
}

/**
 * ألوان الصورة الفريدة لكل تصنيف — مشتقة من روابط الصور التحريرية القديمة،
 * فلا نضيف أي نص عربي جديد هنا (قاعدة العزل اللغوي).
 */
const COLOR_BY_EDITORIAL_IMAGE: Record<string, [string, string]> = {
  [CATEGORY_EDITORIAL_IMAGES.law]: ["0d2b18", "c8a84e"],
  [CATEGORY_EDITORIAL_IMAGES.netherlands]: ["113d22", "c8a84e"],
  [CATEGORY_EDITORIAL_IMAGES.community]: ["14532d", "c8a84e"],
  [CATEGORY_EDITORIAL_IMAGES.culture]: ["451a03", "fde047"],
  [CATEGORY_EDITORIAL_IMAGES.economy]: ["111827", "fbbf24"],
  [CATEGORY_EDITORIAL_IMAGES.islamic]: ["3b2f0b", "fde047"],
  [CATEGORY_EDITORIAL_IMAGES.sports]: ["064e3b", "a7f3d0"],
  [CATEGORY_EDITORIAL_IMAGES.health]: ["0f3d3e", "99f6e4"],
  [CATEGORY_EDITORIAL_IMAGES.education]: ["1e3a8a", "bfdbfe"],
  [CATEGORY_EDITORIAL_IMAGES.europe]: ["0b2545", "8da9c4"],
  [CATEGORY_EDITORIAL_IMAGES.general]: ["113d22", "c8a84e"],
};

/**
 * مسار الصورة الاحتياطية المحلية. الويب يرسم نفس الـ SVG مباشرة (بلا طلب شبكة)،
 * والموبايل يطلب نسخة PNG من /api/placeholder — الألوان والنص متطابقان لأن
 * المصدر واحد: getPremiumPlaceholder. لا خدمة خارجية بعد الآن.
 */
export function getUniqueImageUrl(title?: string | null, category?: string | null): string {
  const params = new URLSearchParams();
  if (title) params.set("title", String(title).slice(0, 120));
  if (category) params.set("category", String(category).slice(0, 60));
  const query = params.toString();
  return `/api/placeholder${query ? `?${query}` : ""}`;
}

/** Placeholder SVG خضراء بتصميم الجالية — تُستخدم كاحتياطي افتراضي ثابت */
export const PLACEHOLDER_IMG = getPremiumPlaceholder(null, null);

/** onError handler: صورة فريدة بعنوان المقال بدل صورة عامة تتكرر في عشرات الأخبار */
export function handleImgError(e: SyntheticEvent<HTMLImageElement>, title?: string | null, category?: string | null) {
  const img = e.currentTarget;
  const fallback = (title || category) ? getPremiumPlaceholder(title, category) : PLACEHOLDER_IMG;
  if (img.src !== fallback) {
    img.src = fallback;
  }
}

/** رابط صورة صالح للمتصفح — الصور العامة تُعتبر كأنها غير موجودة */
function hasUsableImage(img?: string | null): boolean {
  if (!img || isGenericImageUrl(img)) return false;
  const value = img.trim();
  if (!value) return false;
  // صور محلية: /images/news/... أو /uploads/... أو أي مسار نسبي يبدأ بـ /
  if (value.startsWith("/")) return true;
  // روابط خارجية http/https
  if (/^https?:\/\//i.test(value)) return true;
  // data-uri (SVG placeholders)
  if (value.startsWith("data:")) return true;
  return false;
}

/**
 * الصور الخارجية من النطاقات المدرجة في قائمة بروكسي الصور (`MEDIA_PROXY_DOMAINS`)
 * تمرّ عبر `/api/media` فيتحمّلها كاش Vercel ويحوّلها WebP محلياً — بلا حاجة
 * لكتابة ملفات على السيرفر.
 *
 * أما صورة من نطاق خارج القائمة فتُعاد مباشرة إلى المتصفح (مع
 * `referrerPolicy="no-referrer"` في `SafeImage`) بدل تمريرها بالبروكسي:
 * البروكسي يرفض النطاقات غير المدرجة ويحوّل إلى placeholder أخضر، فكانت صور
 * صحيحة تماماً تظهر كبطاقة خضراء فارغة.
 * الصور المحلية (/images/news, /uploads) تمرّ كما هي.
 */
export function remoteMediaUrl(
  img?: string | null,
  title?: string | null,
  category?: string | null,
  size: "thumb" | "card" | "hero" | "detail" | "small" = "card"
): string | null {
  const clean = img?.trim();
  if (!clean || isGenericImageUrl(clean)) return null;

  const DIRECT_BROWSER_DOMAINS = ["sananews.sy"];

  if (/^https?:\/\//i.test(clean)) {
    try {
      const urlObj = new URL(clean);
      const hostname = urlObj.hostname.toLowerCase();
      if (hostname === "sananews.sy" || hostname.endsWith(".sananews.sy")) {
        return getEditorialFallback(title, category);
      }
      const shouldBypass = DIRECT_BROWSER_DOMAINS.some(
        (d) => hostname === d || hostname.endsWith("." + d)
      );
      if (shouldBypass) {
        return clean;
      }
    } catch {
      // ignore invalid URL
    }

    const params = new URLSearchParams();
    params.set("u", clean);
    params.set("s", size);
    if (title) params.set("t", title);
    if (category) params.set("c", category);
    return isMediaProxyAllowedUrl(clean)
      ? `/api/media?${params.toString()}`
      : clean;
  }
  return null;
}
/** للويب: بديل فريد بعنوان المقال (SVG محلي بلا شبكة خارجية) */
export function resolveImage(
  img?: string | null,
  title?: string | null,
  category?: string | null,
  size: "thumb" | "card" | "hero" | "detail" | "small" = "card"
): string {
  const proxied = remoteMediaUrl(img, title, category, size);
  if (proxied) return proxied;
  if (hasUsableImage(img)) return img!;
  return getEditorialFallback(title, category);
}

/** لـ API والموبايل: بديل فريد برابط حقيقي (React لا يعرض SVG من data-uri) */
export function resolveApiImage(
  img?: string | null,
  title?: string | null,
  category?: string | null,
  size: "thumb" | "card" | "hero" | "detail" | "small" = "card"
): string {
  const proxied = remoteMediaUrl(img, title, category, size);
  if (proxied) return proxied;
  if (hasUsableImage(img)) return img!;
  return PLACEHOLDER_IMG;
}
