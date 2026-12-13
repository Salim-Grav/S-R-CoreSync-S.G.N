import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { encryptBuffer } from "@/lib/crypto";
import fs from "fs/promises";
import path from "path";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "File required" }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["jpg", "jpeg", "png", "webp", "pdf"].includes(ext || "")) {
      return NextResponse.json({ error: "Unsupported format" }, { status: 400 });
    }

    const MAX_ID_BYTES = 5 * 1024 * 1024;
    if (typeof file.size === "number" && file.size > MAX_ID_BYTES) {
      return NextResponse.json({ error: "File exceeds 5MB limit" }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_ID_BYTES) {
      return NextResponse.json({ error: "File exceeds 5MB limit" }, { status: 413 });
    }
    const encryptedData = encryptBuffer(buffer);

    // الحل الجذري: تخزين المحتوى المشفر مباشرة كـ Base64
    const base64Encrypted = Buffer.from(encryptedData, "utf8").toString("base64");
    // we use application/octet-stream since it's an encrypted blob, but keep ext for retrieval
    const dataUri = `data:application/octet-stream;name=${ext}.enc;base64,${base64Encrypted}`;

    // Return the data URI
    return NextResponse.json({ url: dataUri });
  } catch (e: unknown) {
    logger.error("API/upload/id-card", "ID Card upload error:", e);
    return NextResponse.json({ error: "Failed to upload ID" }, { status: 500 });
  }
}
