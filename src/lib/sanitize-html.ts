/**
 * مُنقّي HTML للأخبار (Allow-list sanitizer).
 *
 * لماذا؟
 * محتوى الأخبار يأتي من مصادر خارجية (RSS / scraping) ويُحقن في الصفحة عبر
 * `dangerouslySetInnerHTML`. أي وسم `<script>` أو خاصية `onerror` في الخلاصة
 * الخارجية كانت تُنفَّذ في متصفح الزائر (بل وفي متصفح المشرف) على نطاقنا.
 *
 * الفلسفة: نُبقي فقط ما نحتاجه لعرض مقال (نص/عناوين/قوائم/روابط/صور/يوتيوب)
 * ونحذف كل شيء آخر — بما في ذلك كل خصائص الأحداث (`on*`) و`style` و`srcdoc`.
 * التنقية تعمل وقت العرض أيضاً، فتُصلح الصفوف القديمة الموجودة في قاعدة البيانات
 * دون الحاجة إلى إعادة مزامنة.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "hr", "span", "div", "strong", "b", "em", "i", "u", "s", "small",
  "ul", "ol", "li", "blockquote", "figure", "figcaption", "picture", "source",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "img", "iframe", "table", "thead", "tbody", "tr", "th", "td", "code", "pre",
]);

/** وسوم تُحذف مع محتواها بالكامل (لا معنى لإبقاء نصّها). */
const DROP_WITH_CONTENT = [
  "script", "style", "object", "embed", "form", "noscript", "template",
  "svg", "math", "applet", "frame", "frameset", "select", "textarea", "button",
];

const GLOBAL_ATTRS = new Set(["title", "dir", "lang"]);

const TAG_ATTRS: Record<string, string[]> = {
  a: ["href", "target", "rel"],
  img: ["src", "alt", "width", "height", "loading", "decoding", "referrerpolicy"],
  iframe: ["src", "width", "height", "allow", "allowfullscreen", "title", "loading", "referrerpolicy"],
  source: ["src", "srcset", "type", "media"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan"],
};

/** نطاقات يوتيوب/فيميو المسموح تضمينها داخل المقال. */
const ALLOWED_EMBED_HOSTS = [
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "player.vimeo.com",
];

const VOID_TAGS = new Set(["br", "hr", "img", "source"]);

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&colon;?/gi, ":")
    .replace(/&sol;?/gi, "/")
    .replace(/&bsol;?/gi, "\\")
    .replace(/&tab;?/gi, "\t")
    .replace(/&newline;?/gi, "\n");
}

/** رابط آمن فقط: http/https/mailto/tel أو مسار داخلي. */
function isSafeUrl(raw: string, opts: { image?: boolean } = {}): boolean {
  const value = decodeBasicEntities(raw).trim().replace(/[\u0000-\u001f\u007f\s]+/g, "");
  if (!value) return false;
  if (value.startsWith("#") || value.startsWith("/")) return true;
  if (/^(https?:|mailto:|tel:)/i.test(value)) return true;
  if (!opts.image && /^(whatsapp:|viber:)/i.test(value)) return true;
  return false;
}

function isSafeEmbed(raw: string): boolean {
  const value = decodeBasicEntities(raw).trim();
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return ALLOWED_EMBED_HOSTS.includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function parseAttributes(raw: string): Array<{ name: string; value: string | null }> {
  const attrs: Array<{ name: string; value: string | null }> = [];
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? null;
    attrs.push({ name, value });
  }
  return attrs;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildStartTag(tag: string, rawAttrs: string): string {
  const allowed = TAG_ATTRS[tag] ?? [];
  const kept: string[] = [];

  for (const attr of parseAttributes(rawAttrs)) {
    const { name, value } = attr;
    // كل خصائص الأحداث وstyle وid مُستبعدة دائماً.
    if (name.startsWith("on") || name === "style" || name === "id" || name === "srcdoc") continue;
    if (!GLOBAL_ATTRS.has(name) && !allowed.includes(name)) continue;
    if (value === null) {
      if (name === "allowfullscreen") kept.push("allowfullscreen");
      continue;
    }
    if ((name === "href" || name === "src") && !isSafeUrl(value, { image: tag === "img" })) continue;
    if (name === "srcset") continue; // نادراً ما يكون آمناً بهذه البساطة
    if (tag === "iframe" && name === "src" && !isSafeEmbed(value)) continue;
    let finalValue = value;
    // صور فيسبوك داخل متن الخبر تمرّ عبر /api/media حتى تُشفى تلقائياً عند انتهاء توقيعها.
    if (tag === "img" && name === "src" && /^https?:\/\/[^/]*fbcdn\.net\//i.test(value)) {
      finalValue = `/api/media?u=${encodeURIComponent(value)}`;
    }
    kept.push(`${name}="${escapeAttr(finalValue)}"`);
  }

  // صور المحتوى الخارجية تُطلب بلا Referer حتى لا ترفضها المواقع التي تمنع الـ hotlink.
  if (
    tag === "img" &&
    kept.some((a) => /^src="https?:\/\//i.test(a)) &&
    !kept.some((a) => a.startsWith("referrerpolicy="))
  ) {
    kept.push('referrerpolicy="no-referrer"');
  }

  if (tag === "a") {
    const href = kept.find((a) => a.startsWith("href="));
    if (href) {
      const isExternal = /href="(?:https?:)?\/\//i.test(href);
      if (isExternal && !kept.some((a) => a.startsWith("target="))) kept.push('target="_blank"');
      if (!kept.some((a) => a.startsWith("rel="))) kept.push('rel="noopener noreferrer nofollow"');
    }
  }

  if (tag === "iframe") {
    // أي iframe بلا src مسموح يُحذف بالكامل لاحقاً.
    if (!kept.some((a) => a.startsWith("src="))) return "\u0000DROP_IFRAME\u0000";
  }
  if (tag === "img" && !kept.some((a) => a.startsWith("src="))) return "";

  return `<${tag}${kept.length ? " " + kept.join(" ") : ""}>`;
}

export function sanitizeArticleHtml(input: string | null | undefined): string {
  if (!input) return "";
  let html = String(input);

  // 1) التعليقات و CDATA
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<!\[CDATA\[|\]\]>/g, "");

  // 2) الوسوم الخطرة مع محتواها (نُكرّر حتى تُحذف المتداخلة)
  for (const tag of DROP_WITH_CONTENT) {
    const re = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/\\s*${tag}\\s*>`, "gi");
    let previous = "";
    while (previous !== html) {
      previous = html;
      html = html.replace(re, "");
    }
    // وسم مفرد/غير مغلق
    html = html.replace(new RegExp(`<\\/?\\s*${tag}\\b[^>]*>`, "gi"), "");
  }

  // 3) iframes: نُبقي يوتيوب/فيميو فقط (ونحذف غير المسموح مع محتواه)
  html = html.replace(/<iframe\b([^>]*)>[\s\S]*?<\/iframe\s*>/gi, (_, attrs: string) => {
    const tag = buildStartTag("iframe", attrs);
    return tag === "\u0000DROP_IFRAME\u0000" ? "" : `${tag}</iframe>`;
  });
  html = html.replace(/<iframe\b([^>]*)\/?>/gi, (_, attrs: string) => {
    const tag = buildStartTag("iframe", attrs);
    return tag === "\u0000DROP_IFRAME\u0000" ? "" : `${tag}</iframe>`;
  });

  // 4) بقية الوسوم: نُبقي المسموح فقط ونُصفّي خصائصه
  html = html.replace(
    /<(\/?)([a-zA-Z][-a-zA-Z0-9:]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g,
    (_full, slash: string, rawTag: string, attrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return "";
      if (slash) return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
      return buildStartTag(tag, attrs);
    }
  );

  // 5) أي بقايا خطرة (مثل وسم مبتور) + تنظيف المسافات الزائدة
  html = html.replace(/\u0000DROP_IFRAME\u0000/g, "");
  html = html.replace(/(\n\s*){3,}/g, "\n\n");

  return html.trim();
}

/** للاستخدام في المزامنة: نفس المُنقّي لكن مع تنظيف المسافات الإضافية من المصدر. */
export function sanitizeSyncedContent(content: string): string {
  return sanitizeArticleHtml(content);
}
