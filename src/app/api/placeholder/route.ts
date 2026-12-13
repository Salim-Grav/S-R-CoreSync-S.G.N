import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getPremiumPlaceholder } from "@/lib/image-fallback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * صورة احتياطية محلية بصيغة PNG، مولّدة من نفس SVG المستخدم في الويب.
 * الويب يستخدم الـ data-uri مباشرة، والموبايل يطلب هذا المسار —
 * فتتطابق الألوان والنص بين المنصتين دون placehold.co أو أي خدمة خارجية.
 */
export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const title = (params.get("title") || "").slice(0, 120);
    const category = (params.get("category") || "").slice(0, 60);
    const format = params.get("format");
    const accept = req.headers.get("accept") || "";

    // المتصفح يقبل SVG ويعرض الحروف العربية بخطوط النظام بلا توفو (▯▯▯).
    // أما sharp(svg).png() على خادم Linux بلا خطوط عربية فيحوّل العربية إلى مربعات!
    if (format !== "png" && accept.includes("image/svg+xml")) {
      const dataUri = getPremiumPlaceholder(title || null, category || null);
      const encoded = dataUri.slice(dataUri.indexOf(",") + 1);
      const svgText = decodeURIComponent(encoded);
      return new NextResponse(svgText, {
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public, max-age=31536000, immutable",
          Vary: "Accept",
        },
      });
    }

    // لطلبات PNG (الموبايل أو التحميل المباشر): نحذف النص العربي لتفادي ▯▯▯ عند librsvg.
    const pngSafeTitle = /[\u0600-\u06FF]/.test(title) ? null : title || null;
    const dataUri = getPremiumPlaceholder(pngSafeTitle, category || null);
    const encoded = dataUri.slice(dataUri.indexOf(",") + 1);
    const svg = Buffer.from(decodeURIComponent(encoded), "utf8");
    const png = await sharp(svg).png().toBuffer();

    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
        Vary: "Accept",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "placeholder generation failed" }, { status: 500 });
  }
}
