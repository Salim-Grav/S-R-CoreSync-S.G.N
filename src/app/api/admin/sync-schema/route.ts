import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";

const STATEMENTS = [
  `ALTER TABLE "Post" ADD COLUMN "facebookPostId" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "syncedToFbAt" DATETIME;`,
  `ALTER TABLE "Post" ADD COLUMN "syncError" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "telegramMessageId" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "syncedToTgAt" DATETIME;`,
  `ALTER TABLE "Post" ADD COLUMN "tgSyncError" TEXT;`,
  `ALTER TABLE "Post" ADD COLUMN "socialStatusJson" TEXT;`,
];

function tReq(_req: Request, key: string) {
  return getApiMessage("ar", key);
}

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
      return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.unauthorized") }, { status: session?.user ? 403 : 401 });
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
