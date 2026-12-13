import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { membershipState } from "@/lib/membership";
import { getApiMessage } from "@/lib/api-messages";

export const FREE_SERVICE_LIMIT = 3;

export const USER_MEMBERSHIP_TYPES = ["free_trial", "active_member", "expired"] as const;
export type UserMembershipType = (typeof USER_MEMBERSHIP_TYPES)[number];

export const TRACKED_SERVICE_SLUGS = [
  "scan_letter",
  "analyze_letter",
  "cv_builder",
  "toeslagen_calculator",
  "translate",
  "ai_news_translate",
  "legal_consult",
] as const;

export type ServiceQuotaBlockReason = "FREE_LIMIT_REACHED" | "MEMBERSHIP_EXPIRED";

export interface ServiceQuotaSnapshot {
  membershipType: UserMembershipType;
  rawMembershipType: string;
  unlimited: boolean;
  allowed: boolean;
  freeUsesLimit: number;
  freeUsesUsed: number;
  freeUsesRemaining: number;
  membershipExpiresAt: string | null;
  reason: ServiceQuotaBlockReason | null;
  memberPlan: string | null;
}

export interface QuotaInputRow {
  membershipType?: string | null;
  freeUsesCount?: number | null;
  membershipExpiresAt?: Date | string | null;
  roleLevel?: number | null;
  isSystemOwner?: boolean | null;
  members?: {
    plan?: string | null;
    membershipExpiresAt?: Date | string | null;
  } | null;
}

function toValidDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function normalizeUserMembershipType(value: unknown): UserMembershipType {
  if (value === "active_member" || value === "expired" || value === "free_trial") {
    return value;
  }
  return "free_trial";
}

/**
 * Computes the effective service quota state from User + linked Member row.
 */
export function resolveEffectiveMembership(
  row: QuotaInputRow,
  now: Date = new Date()
): ServiceQuotaSnapshot {
  const used = Math.max(0, Number(row.freeUsesCount ?? 0) || 0);
  const memberPlan = row.members?.plan ?? null;
  const memberState = memberPlan ? membershipState(row.members!, now) : "none";

  let effectiveType = normalizeUserMembershipType(row.membershipType);
  let effectiveExpiry = toValidDate(row.membershipExpiresAt);

  if (memberPlan && memberState === "active") {
    effectiveType = "active_member";
    effectiveExpiry = toValidDate(row.members?.membershipExpiresAt) ?? effectiveExpiry;
  } else if (memberPlan && memberState === "expired") {
    effectiveType = "expired";
    effectiveExpiry = toValidDate(row.members?.membershipExpiresAt) ?? effectiveExpiry;
  } else if (effectiveType === "active_member" && (!effectiveExpiry || effectiveExpiry.getTime() <= now.getTime())) {
    effectiveType = "expired";
  }

  const isStaffUnlimited =
    Boolean(row.isSystemOwner) ||
    (typeof row.roleLevel === "number" && Number.isFinite(row.roleLevel) && row.roleLevel <= 2);

  if (isStaffUnlimited || effectiveType === "active_member") {
    return {
      membershipType: effectiveType,
      rawMembershipType: String(row.membershipType ?? "free_trial"),
      unlimited: true,
      allowed: true,
      freeUsesLimit: FREE_SERVICE_LIMIT,
      freeUsesUsed: used,
      freeUsesRemaining: FREE_SERVICE_LIMIT,
      membershipExpiresAt: effectiveExpiry ? effectiveExpiry.toISOString() : null,
      reason: null,
      memberPlan,
    };
  }

  if (effectiveType === "expired") {
    return {
      membershipType: "expired",
      rawMembershipType: String(row.membershipType ?? "expired"),
      unlimited: false,
      allowed: false,
      freeUsesLimit: FREE_SERVICE_LIMIT,
      freeUsesUsed: used,
      freeUsesRemaining: 0,
      membershipExpiresAt: effectiveExpiry ? effectiveExpiry.toISOString() : null,
      reason: "MEMBERSHIP_EXPIRED",
      memberPlan,
    };
  }

  const remaining = Math.max(0, FREE_SERVICE_LIMIT - used);
  const allowed = remaining > 0;
  return {
    membershipType: "free_trial",
    rawMembershipType: String(row.membershipType ?? "free_trial"),
    unlimited: false,
    allowed,
    freeUsesLimit: FREE_SERVICE_LIMIT,
    freeUsesUsed: used,
    freeUsesRemaining: remaining,
    membershipExpiresAt: effectiveExpiry ? effectiveExpiry.toISOString() : null,
    reason: allowed ? null : "FREE_LIMIT_REACHED",
    memberPlan,
  };
}

/**
 * Fetches user + linked Member and returns the current ServiceQuotaSnapshot.
 * Auto-transitions stale `active_member` rows to `expired` when expiry has passed.
 */
export async function getUserServiceQuota(
  userId: string,
  now: Date = new Date()
): Promise<ServiceQuotaSnapshot | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      roleLevel: true,
      isSystemOwner: true,
      membershipType: true,
      freeUsesCount: true,
      membershipExpiresAt: true,
      members: {
        select: {
          plan: true,
          membershipExpiresAt: true,
        },
      },
    },
  });

  if (!user) return null;

  const snapshot = resolveEffectiveMembership(user, now);
  if (snapshot.membershipType === "expired" && user.membershipType !== "expired") {
    await prisma.user
      .updateMany({
        where: { id: userId },
        data: { membershipType: "expired" },
      })
      .catch(() => {});
  }

  return snapshot;
}

export interface ConsumeQuotaResult {
  ok: boolean;
  status: number;
  quota: ServiceQuotaSnapshot | null;
  errorCode?: ServiceQuotaBlockReason | "UNAUTHORIZED";
}

/**
 * Enforces the 3-use free quota (or active/staff unlimited access) and atomically
 * increments `freeUsesCount` + records a row in `ServiceUsageLog`.
 */
export async function consumeServiceQuota(
  userId: string,
  serviceSlug: string,
  now: Date = new Date()
): Promise<ConsumeQuotaResult> {
  const snapshot = await getUserServiceQuota(userId, now);
  if (!snapshot) {
    return { ok: false, status: 401, quota: null, errorCode: "UNAUTHORIZED" };
  }

  if (!snapshot.allowed) {
    return {
      ok: false,
      status: 402,
      quota: snapshot,
      errorCode: snapshot.reason ?? "FREE_LIMIT_REACHED",
    };
  }

  if (!snapshot.unlimited) {
    const updated = await prisma.user.updateMany({
      where: {
        id: userId,
        membershipType: "free_trial",
        freeUsesCount: { lt: FREE_SERVICE_LIMIT },
      },
      data: {
        freeUsesCount: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      const fresh = await getUserServiceQuota(userId, now);
      return {
        ok: false,
        status: 402,
        quota: fresh,
        errorCode: fresh?.reason ?? "FREE_LIMIT_REACHED",
      };
    }

    await prisma.serviceUsageLog.create({
      data: {
        userId,
        serviceSlug: serviceSlug.slice(0, 100),
      },
    });

    const newUsed = snapshot.freeUsesUsed + 1;
    const remaining = Math.max(0, FREE_SERVICE_LIMIT - newUsed);
    return {
      ok: true,
      status: 200,
      quota: {
        ...snapshot,
        freeUsesUsed: newUsed,
        freeUsesRemaining: remaining,
        allowed: remaining > 0,
        reason: remaining > 0 ? null : "FREE_LIMIT_REACHED",
      },
    };
  }

  await prisma.serviceUsageLog.create({
    data: {
      userId,
      serviceSlug: serviceSlug.slice(0, 100),
    },
  });

  return { ok: true, status: 200, quota: snapshot };
}

/**
 * Syncs `User.membershipType` and `User.membershipExpiresAt` when an admin
 * assigns, renews, or clears a paid package on `Member`.
 */
export async function syncUserMembershipFromMember(
  userId: string,
  member: { plan?: string | null; membershipExpiresAt?: Date | string | null },
  now: Date = new Date()
): Promise<UserMembershipType> {
  const state = membershipState(member, now);
  const nextType: UserMembershipType =
    state === "active" ? "active_member" : state === "expired" ? "expired" : "free_trial";
  const nextExpiry = toValidDate(member.membershipExpiresAt);

  await prisma.user.updateMany({
    where: { id: userId },
    data: {
      membershipType: nextType,
      membershipExpiresAt: nextExpiry,
    },
  });

  return nextType;
}

export function extractLocaleFromRequest(req: Request): string {
  const cookieLocale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value;
  if (cookieLocale === "ar" || cookieLocale === "en" || cookieLocale === "nl") {
    return cookieLocale;
  }
  const acceptLang = req.headers.get("accept-language") || "";
  if (acceptLang.startsWith("nl")) return "nl";
  if (acceptLang.startsWith("en")) return "en";
  return "ar";
}

export function buildQuotaBlockedResponse(quota: ServiceQuotaSnapshot, req?: Request) {
  const locale = req ? extractLocaleFromRequest(req) : "ar";
  const isExpired = quota.reason === "MEMBERSHIP_EXPIRED";
  const errorKey = isExpired ? "errors.membershipExpired" : "errors.freeLimitReached";
  const message = getApiMessage(locale, errorKey);

  return NextResponse.json(
    {
      error: message,
      msg: message,
      allowed: false,
      remaining: 0,
      reason: isExpired ? "expired" : "limit_reached",
      code: quota.reason ?? "FREE_LIMIT_REACHED",
      errorCode: quota.reason ?? "FREE_LIMIT_REACHED",
      quota,
      upgradeUrl: "/pricing",
    },
    { status: 402 }
  );
}

export interface ServiceAccessCheckResult {
  allowed: boolean;
  remaining?: "unlimited" | number;
  reason?: "not_logged_in" | "invalid_user" | "expired" | "limit_reached";
  msg?: string;
  quota?: ServiceQuotaSnapshot | null;
}

/**
 * TypeScript counterpart of `checkServiceAccess($pdo, $userId, $serviceSlug, $consumeUse)`:
 * checks login, board/developer bypass (roleLevel <= 2), active expiry, and the 3-use limit.
 */
export async function checkServiceAccess(
  userId: string | null | undefined,
  serviceSlug: string,
  consumeUse = false,
  locale = "ar",
  now: Date = new Date()
): Promise<ServiceAccessCheckResult> {
  if (!userId) {
    return {
      allowed: false,
      reason: "not_logged_in",
      msg: getApiMessage(locale, "serviceQuota.signInRequired"),
    };
  }

  if (consumeUse) {
    const res = await consumeServiceQuota(userId, serviceSlug, now);
    if (!res.quota) {
      return {
        allowed: false,
        reason: "invalid_user",
        msg: getApiMessage(locale, "errors.membershipExpired"),
      };
    }
    if (!res.ok) {
      const isExpired = res.quota.reason === "MEMBERSHIP_EXPIRED";
      return {
        allowed: false,
        reason: isExpired ? "expired" : "limit_reached",
        msg: getApiMessage(locale, isExpired ? "errors.membershipExpired" : "errors.freeLimitReached"),
        quota: res.quota,
      };
    }
    return {
      allowed: true,
      remaining: res.quota.unlimited ? "unlimited" : res.quota.freeUsesRemaining,
      quota: res.quota,
    };
  }

  const quota = await getUserServiceQuota(userId, now);
  if (!quota) {
    return {
      allowed: false,
      reason: "invalid_user",
      msg: getApiMessage(locale, "errors.membershipExpired"),
    };
  }
  if (!quota.allowed) {
    const isExpired = quota.reason === "MEMBERSHIP_EXPIRED";
    return {
      allowed: false,
      reason: isExpired ? "expired" : "limit_reached",
      msg: getApiMessage(locale, isExpired ? "errors.membershipExpired" : "errors.freeLimitReached"),
      quota,
    };
  }
  return {
    allowed: true,
    remaining: quota.unlimited ? "unlimited" : quota.freeUsesRemaining,
    quota,
  };
}

export function computeSubscriptionExpiry(months = 12, now: Date = new Date()): Date {
  const safeMonths = Math.min(Math.max(Math.floor(Number(months) || 12), 1), 60);
  const expiry = new Date(now.getTime());
  expiry.setMonth(expiry.getMonth() + safeMonths);
  return expiry;
}

/**
 * TypeScript counterpart of `activateMemberSubscription($pdo, $targetUserId, $months = 12)`:
 * activates `membershipType = "active_member"`, `status = "active"`, sets `membershipExpiresAt`,
 * and syncs any linked Member row.
 */
export async function activateMemberSubscription(
  targetUserId: string,
  months = 12,
  now: Date = new Date()
): Promise<{ ok: boolean; membershipExpiresAt: Date }> {
  const membershipExpiresAt = computeSubscriptionExpiry(months, now);
  const updated = await prisma.user.updateMany({
    where: { id: targetUserId },
    data: {
      membershipType: "active_member",
      membershipExpiresAt,
      status: "active",
    },
  });

  if (updated.count > 0) {
    await (prisma as any).member
      ?.updateMany?.({
        where: { userId: targetUserId },
        data: {
          membershipStartedAt: now,
          membershipExpiresAt,
        },
      })
      ?.catch?.(() => {});
  }

  return { ok: updated.count > 0, membershipExpiresAt };
}
