import { NextResponse } from "next/server";
import { requireAuthorize } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { getSessionUser } from "@/lib/mobile-auth";
import fs from "fs/promises";
import path from "path";
import { logger } from "@/lib/logger";

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id || !(await requireAuthorize(user.id, "media.upload")))
    return NextResponse.json({ error: t(req, 'api.unauthorized') }, { status: 403 });

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: t(req, 'api.fileRequired') }, { status: 400 });

    const ext = file.name.split(".").pop()?.toLowerCase();
    // 🚨 SVG مُستبعد: يمكن أن يحمل <script> ويُنفَّذ من نطاقنا (XSS مخزّن).
    if (!["jpg", "jpeg", "png", "gif", "webp"].includes(ext || ""))
      return NextResponse.json({ error: t(req, 'api.unsupportedFormat') }, { status: 400 });

    // سقف 5MB قبل القراءة في الذاكرة (كان بلا حد → استنزاف ذاكرة/تكلفة).
    const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
    if (typeof file.size === "number" && file.size > MAX_UPLOAD_BYTES)
      return NextResponse.json({ error: t(req, 'api.fileTooLarge') }, { status: 413 });

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_UPLOAD_BYTES)
      return NextResponse.json({ error: t(req, 'api.fileTooLarge') }, { status: 413 });
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    // الحل الجذري: تحويل الصورة إلى Base64 وتخزينها كبيانات نصية
    // هذا يلغي الحاجة لـ Vercel Blob أو أي خدمة خارجية تماماً ويحل مشكلة الحظر!
    const mimeType = file.type && file.type.startsWith("image/") ? file.type : `image/${ext}`;
    const base64Data = `data:${mimeType};base64,${buffer.toString("base64")}`;

    return NextResponse.json({ url: base64Data });
  } catch (error: any) {
    logger.error("API/upload", "Upload error:", error);
    return NextResponse.json({ error: t(req, 'api.internalError') }, { status: 500 });
  }
}
