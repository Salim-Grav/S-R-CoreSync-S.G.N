import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { promises as fs } from "fs";
import path from "path";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "يجب تسجيل الدخول كمسؤول" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "لم يتم إرسال ملف" }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    const mimeByExt: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = ext ? mimeByExt[ext] : undefined;
    if (!mimeType) {
      return NextResponse.json(
        { error: "صيغة الملف غير مدعومة. يُسمح بـ: jpg, jpeg, png, webp" },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "حجم الملف يتجاوز 5MB المسموح به" },
        { status: 413 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "حجم الملف يتجاوز 5MB المسموح به" },
        { status: 413 }
      );
    }

    const base64Data = `data:${mimeType};base64,${buffer.toString("base64")}`;

    return NextResponse.json({ url: base64Data });
  } catch {
    return NextResponse.json({
      error: "فشل رفع الصورة", // i18n-ignore — admin-only error fallback
    }, { status: 500 });
  }
}
