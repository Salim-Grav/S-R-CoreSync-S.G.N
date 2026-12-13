import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import {
  buildQuotaBlockedResponse,
  consumeServiceQuota,
  getUserServiceQuota,
} from "@/lib/service-quota";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope");

  if (scope === "admin") {
    const ctx = await getUserAuthContext(sessionUser.id);
    if (!ctx || (!ctx.isSystemOwner && ctx.roleLevel > 1 && !ctx.flags.canViewReports)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 50, 1), 200);
    const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);
    const serviceSlug = searchParams.get("serviceSlug")?.trim();
    const userId = searchParams.get("userId")?.trim();

    const where: Record<string, unknown> = {};
    if (serviceSlug) where.serviceSlug = serviceSlug;
    if (userId) where.userId = userId;

    const [logs, total, byService] = await Promise.all([
      prisma.serviceUsageLog.findMany({
        where,
        orderBy: { usedAt: "desc" },
        take: limit,
        skip: offset,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              membershipType: true,
              freeUsesCount: true,
              membershipExpiresAt: true,
            },
          },
        },
      }),
      prisma.serviceUsageLog.count({ where }),
      prisma.serviceUsageLog.groupBy({
        by: ["serviceSlug"],
        _count: { _all: true },
      }),
    ]);

    return NextResponse.json({
      logs,
      total,
      limit,
      offset,
      summary: byService.map((row) => ({
        serviceSlug: row.serviceSlug,
        count: row._count._all,
      })),
    });
  }

  const quota = await getUserServiceQuota(sessionUser.id);
  if (!quota) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logs = await prisma.serviceUsageLog.findMany({
    where: { userId: sessionUser.id },
    orderBy: { usedAt: "desc" },
    take: 25,
    select: {
      id: true,
      serviceSlug: true,
      usedAt: true,
    },
  });

  return NextResponse.json({
    allowed: quota.allowed,
    remaining: quota.unlimited ? "unlimited" : quota.freeUsesRemaining,
    quota,
    logs,
  });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const serviceSlug = typeof body?.serviceSlug === "string" ? body.serviceSlug.trim() : "";
  if (!serviceSlug || serviceSlug.length > 100) {
    return NextResponse.json({ error: "Valid serviceSlug is required" }, { status: 400 });
  }

  const shouldConsume = body?.consume !== false;
  if (!shouldConsume) {
    const quota = await getUserServiceQuota(sessionUser.id);
    if (!quota) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!quota.allowed) {
      return buildQuotaBlockedResponse(quota, req);
    }
    return NextResponse.json({
      ok: true,
      allowed: quota.allowed,
      remaining: quota.unlimited ? "unlimited" : quota.freeUsesRemaining,
      quota,
    });
  }

  const result = await consumeServiceQuota(sessionUser.id, serviceSlug);
  if (!result.ok) {
    if (!result.quota) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return buildQuotaBlockedResponse(result.quota, req);
  }

  return NextResponse.json({
    ok: true,
    allowed: Boolean(result.quota?.allowed),
    remaining: result.quota?.unlimited ? "unlimited" : (result.quota?.freeUsesRemaining ?? 0),
    quota: result.quota,
  });
}
