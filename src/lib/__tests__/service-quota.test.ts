import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/mobile-auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/server-permissions", () => ({ getUserAuthContext: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
const redirectMock = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectMock(url) }));
vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    serviceUsageLog: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { getSessionUser } from "@/lib/mobile-auth";
import { enforceServicePageAccess } from "../service-gate";
import {
  FREE_SERVICE_LIMIT,
  activateMemberSubscription,
  checkServiceAccess,
  computeSubscriptionExpiry,
  consumeServiceQuota,
  resolveEffectiveMembership,
  syncUserMembershipFromMember,
} from "../service-quota";
import { GET as usageGET, POST as usagePOST } from "@/app/api/services/usage/route";

const mockedSessionUser = vi.mocked(getSessionUser);
const mockedServerSession = vi.mocked(getServerSession);

describe("Service Quota Engine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedSessionUser.mockResolvedValue(null as any);
  });

  it("allows up to 3 free trials and blocks the 4th attempt", () => {
    const now = new Date("2026-12-13T10:00:00Z");

    const use0 = resolveEffectiveMembership({ membershipType: "free_trial", freeUsesCount: 0, roleLevel: 3 }, now);
    expect(use0.allowed).toBe(true);
    expect(use0.freeUsesLimit).toBe(FREE_SERVICE_LIMIT);
    expect(use0.freeUsesRemaining).toBe(3);

    const use2 = resolveEffectiveMembership({ membershipType: "free_trial", freeUsesCount: 2, roleLevel: 3 }, now);
    expect(use2.allowed).toBe(true);
    expect(use2.freeUsesRemaining).toBe(1);

    const use3 = resolveEffectiveMembership({ membershipType: "free_trial", freeUsesCount: 3, roleLevel: 3 }, now);
    expect(use3.allowed).toBe(false);
    expect(use3.freeUsesRemaining).toBe(0);
    expect(use3.reason).toBe("FREE_LIMIT_REACHED");
  });

  it("grants unlimited access to active_member and detects expired memberships", () => {
    const now = new Date("2026-12-13T10:00:00Z");

    const active = resolveEffectiveMembership(
      {
        membershipType: "active_member",
        freeUsesCount: 3,
        membershipExpiresAt: "2027-01-13T00:00:00Z",
        roleLevel: 3,
      },
      now
    );
    expect(active.unlimited).toBe(true);
    expect(active.allowed).toBe(true);
    expect(active.membershipType).toBe("active_member");

    const expired = resolveEffectiveMembership(
      {
        membershipType: "active_member",
        freeUsesCount: 3,
        membershipExpiresAt: "2026-12-01T00:00:00Z",
        roleLevel: 3,
      },
      now
    );
    expect(expired.unlimited).toBe(false);
    expect(expired.allowed).toBe(false);
    expect(expired.membershipType).toBe("expired");
    expect(expired.reason).toBe("MEMBERSHIP_EXPIRED");
  });

  it("inherits active or expired status from linked Member package", () => {
    const now = new Date("2026-12-13T10:00:00Z");

    const syncedActive = resolveEffectiveMembership(
      {
        membershipType: "free_trial",
        freeUsesCount: 3,
        roleLevel: 3,
        members: { plan: "vip_monthly", membershipExpiresAt: "2027-01-01T00:00:00Z" },
      },
      now
    );
    expect(syncedActive.membershipType).toBe("active_member");
    expect(syncedActive.unlimited).toBe(true);
    expect(syncedActive.memberPlan).toBe("vip_monthly");

    const boardHead = resolveEffectiveMembership(
      { membershipType: "free_trial", freeUsesCount: 3, roleLevel: 2, isSystemOwner: false },
      now
    );
    expect(boardHead.unlimited).toBe(true);
    expect(boardHead.allowed).toBe(true);
  });

  it("handles checkServiceAccess for guest, missing user, expired active_member, and consumeUse", async () => {
    const guest = await checkServiceAccess(null, "scan_letter");
    expect(guest.allowed).toBe(false);
    expect(guest.reason).toBe("not_logged_in");

    vi.mocked((prisma as any).user.findUnique).mockResolvedValueOnce(null);
    const missing = await checkServiceAccess("missing-id", "scan_letter");
    expect(missing.allowed).toBe(false);
    expect(missing.reason).toBe("invalid_user");

    vi.mocked((prisma as any).user.findUnique).mockResolvedValueOnce({
      id: "u-no-exp",
      roleLevel: 3,
      isSystemOwner: false,
      membershipType: "active_member",
      freeUsesCount: 0,
      membershipExpiresAt: null,
      members: null,
    });
    vi.mocked((prisma as any).user.updateMany).mockResolvedValue({ count: 1 });
    const noExpiry = await checkServiceAccess("u-no-exp", "scan_letter");
    expect(noExpiry.allowed).toBe(false);
    expect(noExpiry.reason).toBe("expired");
  });

  it("atomically increments freeUsesCount and logs usage via consumeServiceQuota", async () => {
    vi.mocked((prisma as any).user.findUnique).mockResolvedValue({
      id: "u1",
      roleLevel: 3,
      isSystemOwner: false,
      membershipType: "free_trial",
      freeUsesCount: 1,
      membershipExpiresAt: null,
      members: null,
    });
    vi.mocked((prisma as any).user.updateMany).mockResolvedValue({ count: 1 });
    vi.mocked((prisma as any).serviceUsageLog.create).mockResolvedValue({ id: "log1" });

    const res = await consumeServiceQuota("u1", "scan_letter");
    expect(res.ok).toBe(true);
    expect(res.quota?.freeUsesUsed).toBe(2);
    expect(res.quota?.freeUsesRemaining).toBe(1);
    expect((prisma as any).serviceUsageLog.create).toHaveBeenCalledWith({
      data: { userId: "u1", serviceSlug: "scan_letter" },
    });
  });

  it("returns 402 on POST /api/services/usage when free quota is exhausted", async () => {
    mockedSessionUser.mockResolvedValue({ id: "u2", roleLevel: 3 } as any);
    vi.mocked((prisma as any).user.findUnique).mockResolvedValue({
      id: "u2",
      roleLevel: 3,
      isSystemOwner: false,
      membershipType: "free_trial",
      freeUsesCount: 3,
      membershipExpiresAt: null,
      members: null,
    });

    const req = new NextRequest("http://localhost/api/services/usage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceSlug: "cv_builder" }),
    });
    const res = await usagePOST(req);
    expect(res.status).toBe(402);
    const data = await res.json();
    expect(data.code).toBe("FREE_LIMIT_REACHED");
    expect(data.upgradeUrl).toBe("/pricing");
  });

  it("returns 401 on unauthenticated GET /api/services/usage", async () => {
    const res = await usageGET(new NextRequest("http://localhost/api/services/usage"));
    expect(res.status).toBe(401);
  });

  it("syncUserMembershipFromMember sets active_member or expired based on Member dates", async () => {
    vi.mocked((prisma as any).user.updateMany).mockResolvedValue({ count: 1 });
    const now = new Date("2026-12-13T10:00:00Z");

    const nextActive = await syncUserMembershipFromMember(
      "u1",
      { plan: "vip_yearly", membershipExpiresAt: new Date("2027-12-13T10:00:00Z") },
      now
    );
    expect(nextActive).toBe("active_member");

    const nextExpired = await syncUserMembershipFromMember(
      "u1",
      { plan: "vip_monthly", membershipExpiresAt: new Date("2026-11-01T00:00:00Z") },
      now
    );
    expect(nextExpired).toBe("expired");
  });

  it("redirects blocked users from gated service pages via enforceServicePageAccess", async () => {
    mockedServerSession.mockResolvedValueOnce(null as any);
    await expect(enforceServicePageAccess("ar", "scan_letter")).rejects.toThrow(
      "NEXT_REDIRECT:/ar/pricing?reason=not_logged_in&service=scan_letter"
    );

    mockedServerSession.mockResolvedValueOnce({ user: { id: "u-limit" } } as any);
    vi.mocked((prisma as any).user.findUnique).mockResolvedValueOnce({
      id: "u-limit",
      roleLevel: 3,
      isSystemOwner: false,
      membershipType: "free_trial",
      freeUsesCount: 3,
      membershipExpiresAt: null,
      members: null,
    });
    await expect(enforceServicePageAccess("nl", "cv_builder")).rejects.toThrow(
      "NEXT_REDIRECT:/nl/pricing?reason=limit_reached&service=cv_builder"
    );
  });

  it("activates subscription for N months and sets user active + expiry date", async () => {
    vi.mocked((prisma as any).user.updateMany).mockResolvedValueOnce({ count: 1 });
    const now = new Date("2026-12-13T10:00:00Z");
    const expected = computeSubscriptionExpiry(12, now);

    const res = await activateMemberSubscription("u1", 12, now);
    expect(res.ok).toBe(true);
    expect(res.membershipExpiresAt.getFullYear()).toBe(2027);
    expect((prisma as any).user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: {
        membershipType: "active_member",
        membershipExpiresAt: expected,
        status: "active",
      },
    });
  });
});
