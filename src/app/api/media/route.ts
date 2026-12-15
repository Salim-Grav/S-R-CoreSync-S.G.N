import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { isMediaProxyAllowed } from "@/lib/media-allowlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * بروكسي صور المصادر: يمنع الاعتماد على الـ hotlink، ويوحّد الشكل والمقاس،
 * ويستفيد من كاش Vercel (Cache-Control طويل للرد الناجح فقط).
 * القائمة البيضاء في `@/lib/media-allowlist` مشتركة مع `image-fallback` حتى
 * لا ترسل الواجهة إلى البروكسي صورةً من نطاق غير مدرج (كانت تُستبدل ببطاقة خضراء).
 *
 * ⚠️ الحل الجذري لمشكلة القصّ والشرائط الفارغة: النسبة تُوحَّد **هنا على الخادم**
 * بقصٍّ مركزي (`fit: "cover"` + `position: "centre"`) لكل preset، فتصل الواجهةَ
 * صورةٌ بنفس نسبة إطارها تماماً (16/9 للبطاقات، 4/3 للمصغّرات الثانوية) ولا تحتاج
 * أي `object-contain`/`object-cover` ولا حيل الطبقتين. سابقاً كان `fit: "inside"`
 * يُبقي الصورة المربعة (بوستات فيسبوك) مربعة، فكانت الواجهة `object-cover`
 * تقصّها أو تملأ الحواف بشرائط فارغة.
 *
 * كسر كاش النسخ القديمة: غيّرت القصّ من inside إلى cover، فأضفنا `v=2`
 * لروابط البروكسي حتى لا تُخدَّم نسخ «داخل فقط» القديمة المخزّنة من CDN.
 */

/** أحجام جاهزة بدل مقاس واحد ثابت للجميع — كلها بنسخة مقصوصة للنسبة المطلوبة. */
const SIZE_PRESETS: Record<string, { width: number; height: number }> = {
  // النسبة يجب أن تطابق إطار العرض بالضبط: card = 16/9 (أطر aspect-[16/9]
  // و aspect-video في بطاقات الأخبار)، وsmall/	humb = 4/3 (أطر المصغّرات الصغيرة).
  // أي انحراف في النسبة يجعل المتصفح يقصّ الصورة أو يترك شرائط فارغة.
  card: { width: 768, height: 432 },
  hero: { width: 1440, height: 810 },
  detail: { width: 1600, height: 900 },
  small: { width: 480, height: 360 },
  thumb: { width: 400, height: 300 },
};

/** أقصى حجم نُنزّله قبل التحويل (حماية من استنزاف الذاكرة/التكلفة). */
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
/** أقصى عدد بكسل مسموح لفك ترميز الصورة. */
const MAX_INPUT_PIXELS = 40_000_000;
/** أقصى عدد تحويلات (redirect) نتبعها، مع التحقق من كل مضيف. */
const MAX_REDIRECTS = 3;

function placeholderRedirect(req: NextRequest, title: string, category: string) {
  const params = new URLSearchParams();
  if (title) params.set("title", title);
  if (category) params.set("category", category);
  const query = params.toString();
  const url = new URL(`/api/placeholder${query ? `?${query}` : ""}`, req.url);
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

type SafeFetchResult = { ok: true; res: Response } | { ok: false };

/**
 * جلب الصورة بيدوياً مع التحقق من المضيف في **كل** خطوة.
 *
 * 🚨 كان `redirect: "follow"` مع فحص المضيف الأول فقط: أي نطاق مسموح
 * يعيد التوجيه إلى عنوان داخلي (169.254.169.254 / localhost) فيتحول
 * البروكسي إلى SSRF. الآن كل تحويل يُفحص، وأي مضيف غير مسموح يوقف الطلب.
 */
async function safeFetch(startUrl: string, headers: Record<string, string>): Promise<SafeFetchResult> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return { ok: false };
    }
    if (!["http:", "https:"].includes(parsed.protocol) || !isMediaProxyAllowed(parsed.hostname)) return { ok: false };

    const res = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
      headers,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return { ok: false };
      current = new URL(location, current).href;
      continue;
    }
    if (!res.ok) return { ok: false };

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.startsWith("image/")) return { ok: false };
    const length = Number(res.headers.get("content-length") || 0);
    if (length && length > MAX_SOURCE_BYTES) return { ok: false };
    return { ok: true, res };
  }
  return { ok: false };
}

/** يقرأ الجسم مع سقف صارم على الحجم. */
async function readCapped(res: Response, maxBytes: number): Promise<Buffer | null> {
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > maxBytes ? null : buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const raw = String(params.get("u") || "").trim();
  const title = (params.get("t") || "").slice(0, 120);
  const category = (params.get("c") || "").slice(0, 60);
  const preset = SIZE_PRESETS[String(params.get("s") || "card")] || SIZE_PRESETS.card;
  const fallback = () => placeholderRedirect(req, title, category);

  if (!raw || raw.length > 2048) return fallback();

  let source: URL;
  try {
    source = new URL(raw);
  } catch {
    return fallback();
  }
  if (!["http:", "https:"].includes(source.protocol) || !isMediaProxyAllowed(source.hostname)) {
    return fallback();
  }

  // zyrosite يخدم AVIF تحت امتداد jpg عبر format=auto — نطلب الأصل.
  let target = raw;
  if (target.includes("cdn-cgi/image/")) target = target.replace(/cdn-cgi\/image\/[^/]+\//, "");

  const userAgents = [
    "curl/8.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  ];

  async function tryConvert(urlToFetch: string, isEphemeralCdn: boolean): Promise<NextResponse | null> {
    let fetchHost = "";
    try {
      fetchHost = new URL(urlToFetch).hostname;
    } catch {
      return null;
    }
    const localReferer = fetchHost.includes("fbcdn.net")
      ? "https://www.facebook.com/"
      : `${new URL(urlToFetch).origin}/`;

    for (const userAgent of userAgents) {
      try {
        const fetched = await safeFetch(urlToFetch, {
          "User-Agent": userAgent,
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          Referer: localReferer,
        });
        if (!fetched.ok) continue;

        const buffer = await readCapped(fetched.res, MAX_SOURCE_BYTES);
        if (!buffer || buffer.length < 100) continue;

        const resized = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
          .rotate()
          // cover + centre: يقصّ الصورة على نسبة الـ preset نفسها (16/9 أو 4/3)
          // من المنتصف — الصورة الواصلة للواجهة مطابقة لإطارها فلا قصّ إضافي
          // ولا شرائط فارغة، وتبقى منطقة الاهتمام المركزية (الوجوه/النصوص الوسطى).
          .resize({
            width: preset.width,
            height: preset.height,
            fit: "cover",
            position: "centre",
          });
        const webp = await resized.webp({ quality: 72 }).toBuffer();

        // روابط fbcdn توقيعها مؤقت: لا نحفظها immutable لسنة إن لم تُرفع إلى Blob.
        const cacheHeader = isEphemeralCdn && !fetchHost.includes("vercel-storage.com")
          ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
          : "public, max-age=31536000, immutable";

        return new NextResponse(new Uint8Array(webp), {
          headers: {
            "Content-Type": "image/webp",
            "Cache-Control": cacheHeader,
            "Content-Length": String(webp.length),
          },
        });
      } catch {
        // جرّب User-Agent التالي
      }
    }
    return null;
  }

  const isFbCdn = source.hostname.includes("fbcdn.net");
  const direct = await tryConvert(target, isFbCdn);
  if (direct) return direct;

  // إن انتهى توقيع صورة فيسبوك (403)، نُجدّد الرابط تلقائياً من Graph API ونحدّث DB.
  if (isFbCdn) {
    try {
      const { healExpiredFacebookImage } = await import("@/lib/facebook-media-heal");
      const healed = await healExpiredFacebookImage(raw);
      if (healed && healed !== raw) {
        const recovered = await tryConvert(healed, healed.includes("fbcdn.net"));
        if (recovered) return recovered;
      }
    } catch {
      // ارجع للصورة البديلة
    }
  }

  return fallback();
}
