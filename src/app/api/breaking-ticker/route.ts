import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import {
  getBreakingTickerPayload,
  setBreakingTickerEnabled,
} from "@/lib/breaking-ticker";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const locale = searchParams.get("locale") || "ar";
  const excludeRaw = searchParams.get("exclude") || "";
  const excludeSlugs = excludeRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const payload = await getBreakingTickerPayload(locale, excludeSlugs);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function PUT(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getUserAuthContext(sessionUser.id);
  const allowed =
    ctx &&
    (ctx.isSystemOwner ||
      ctx.roleLevel <= 1 ||
      ctx.flags.canApprovePublish ||
      sessionUser.role === "admin");

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  if (typeof body?.enabled !== "boolean") {
    return NextResponse.json({ error: "enabled boolean is required" }, { status: 400 });
  }

  const enabled = await setBreakingTickerEnabled(body.enabled);
  try {
    await recordAuditLog({
      userId: sessionUser.id,
      action: "settings.breaking_ticker",
      targetTable: "AppSetting",
      targetId: "breaking_ticker",
      details: { enabled },
      req,
    });
  } catch {
    // non-fatal
  }

  return NextResponse.json({ ok: true, enabled });
}
