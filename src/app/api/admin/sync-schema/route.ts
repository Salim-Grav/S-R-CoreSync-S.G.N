import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

const STATEMENTS = [
  `ALTER TABLE "Post" ADD COLUMN "facebookPostId" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "syncedToFbAt" DATETIME;`,
  `ALTER TABLE "Post" ADD COLUMN "syncError" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "telegramMessageId" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "syncedToTgAt" DATETIME;`,
  `ALTER TABLE "Post" ADD COLUMN "tgSyncError" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "socialStatusJson" TEXT;`,
];

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as { role?: string } | undefined)?.role?.toLowerCase();
    if (!session?.user || !["admin", "owner", "superadmin"].includes(role || "")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const results: { sql: string; status: "added" | "already_exists" | "error"; detail?: string }[] = [];

    for (const sql of STATEMENTS) {
      try {
        await prisma.$executeRawUnsafe(sql);
        results.push({ sql, status: "added" });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/duplicate column/i.test(msg) || /already exists/i.test(msg)) {
          results.push({ sql, status: "already_exists" });
        } else {
          results.push({ sql, status: "error", detail: msg });
        }
      }
    }

    return NextResponse.json({ ok: true, results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Migration failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
