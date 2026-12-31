import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import fs from "fs";
import path from "path";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const mappingFilePath = path.join(process.cwd(), "src", "lib", "board-mapping.json");
const SETTING_KEY = "board_mapping";

export async function GET() {
  try {
    const row = await prisma.appSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true },
    });
    if (row?.value) {
      try {
        return NextResponse.json({ success: true, mapping: JSON.parse(row.value) });
      } catch {
        /* fallback to file */
      }
    }
    if (fs.existsSync(mappingFilePath)) {
      const mapping = JSON.parse(fs.readFileSync(mappingFilePath, "utf-8"));
      return NextResponse.json({ success: true, mapping });
    }
    return NextResponse.json({ success: true, mapping: {} });
  } catch (error: unknown) {
    logger.error("API/board/align GET", error);
    return NextResponse.json({ success: false, error: "Failed to load mapping" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "admin") {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { mapping } = await request.json();
    if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) {
      return NextResponse.json({ success: false, error: "Invalid mapping data" }, { status: 400 });
    }

    const serialized = JSON.stringify(mapping, null, 2);

    // 1. Persist in database (works on Vercel serverless)
    await prisma.appSetting.upsert({
      where: { key: SETTING_KEY },
      update: { value: serialized },
      create: { key: SETTING_KEY, value: serialized },
    });

    // 2. Also update local JSON file when writable (dev convenience)
    if (process.env.NODE_ENV !== "production") {
      try {
        const dir = path.dirname(mappingFilePath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(mappingFilePath, serialized, "utf-8");
      } catch (fsErr) {
        logger.warn("API/board/align", "Could not write local board-mapping.json:", fsErr);
      }
    }

    // 3. Update the database board members
    const updatedCount = { count: 0 };
    for (const [nameEn, filename] of Object.entries(mapping)) {
      if (typeof filename === "string" && filename && !filename.includes("..") && !filename.includes("/")) {
        const member = await (prisma as any).boardMember.findFirst({
          where: { nameEn },
        });
        if (member) {
          await (prisma as any).boardMember.update({
            where: { id: member.id },
            data: { image: `/images/board/${filename}` },
          });
          updatedCount.count++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Successfully updated ${updatedCount.count} board members in the database.`,
      mapping,
    });
  } catch (error: unknown) {
    logger.error("API/board/align", error);
    return NextResponse.json({ success: false, error: "Failed to save mapping" }, { status: 500 });
  }
}
