import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireAuthorize } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db";
import {
  ensureFeatureFlagsSeeded,
  getAllFeatureFlags,
  invalidateFeatureFlagsCache,
} from "@/lib/feature-flags";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";

function tReq(_req: Request, key: string) {
  return getApiMessage("ar", key);
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "settings.manage"))) {
    return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.unauthorized") }, { status: session?.user ? 403 : 401 });
  }

  try {
    await ensureFeatureFlagsSeeded();
    const flags = await getAllFeatureFlags(true);
    return NextResponse.json({ flags }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logger.error("API/admin/feature-flags", "GET error:", err);
    return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.internalError") }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "settings.manage"))) {
    return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.unauthorized") }, { status: session?.user ? 403 : 401 });
  }

  try {
    await ensureFeatureFlagsSeeded();
    const body = await req.json();

    const updates: Array<{ key: string; isEnabled?: boolean; isVisible?: boolean }> = Array.isArray(
      body?.updates
    )
      ? body.updates
      : body?.key
        ? [{ key: String(body.key), isEnabled: body.isEnabled, isVisible: body.isVisible }]
        : [];

    if (updates.length === 0) {
      return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.missingFeatureFlagKey") }, { status: 400 });
    }

    for (const item of updates) {
      if (!item.key || typeof item.key !== "string") continue;
      const existing = await prisma.featureFlag.findUnique({ where: { key: item.key } });
      if (!existing) {
        return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.unknownFeatureFlag") }, { status: 404 });
      }

      const nextEnabled =
        typeof item.isEnabled === "boolean" ? item.isEnabled : existing.isEnabled;
      const nextVisible =
        typeof item.isVisible === "boolean"
          ? item.isVisible
          : nextEnabled
            ? typeof item.isEnabled === "boolean"
              ? item.isEnabled
              : existing.isVisible
            : false;

      await prisma.featureFlag.update({
        where: { key: item.key },
        data: {
          isEnabled: nextEnabled,
          isVisible: nextVisible,
          updatedBy: session.user.id,
        },
      });

      await recordAuditLog({
        userId: session.user.id,
        action: "FEATURE_FLAG_UPDATE",
        targetTable: "feature_flags",
        targetId: existing.id,
        details: `${item.key}: enabled=${nextEnabled}, visible=${nextVisible}`,
      });
    }

    invalidateFeatureFlagsCache();
    const flags = await getAllFeatureFlags(true);
    return NextResponse.json({ ok: true, flags });
  } catch (err) {
    logger.error("API/admin/feature-flags", "PATCH error:", err);
    return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.internalError") }, { status: 500 });
  }
}
