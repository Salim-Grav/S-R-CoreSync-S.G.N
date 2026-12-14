import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  upsert: vi.fn(),
  findFirstCard: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    featureFlag: { findMany: mocks.findMany, upsert: mocks.upsert },
    membershipCard: { findFirst: mocks.findFirstCard },
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import {
  DEFAULT_FEATURE_FLAGS,
  SERVICE_DISABLED_MESSAGE,
  getAllFeatureFlags,
  getFeatureFlagsSnapshot,
  guardFeatureApi,
  invalidateFeatureFlagsCache,
  isFeatureEnabled,
  isFeatureVisible,
} from "../feature-flags";
import {
  defaultCardExpiryDate,
  extractVerificationCode,
  formatCardNumber,
  formatWesternDate,
  generateCardQrToken,
  getEffectiveCardStatus,
  nextSequentialCardNumber,
  normalizeCardMembershipType,
  normalizeCardStatus,
  toPublicCardVerification,
} from "../membership-cards";
import {
  CARD_TYPE_VALUES,
  buildCardQrImageUrl,
  buildCardVerifyUrl,
  cardTypeMessageKey,
  computeCardDisplayStatus,
  formatCardDate,
} from "../card-display";
import {
  GET as verifyCardGET,
  POST as verifyCardPOST,
} from "@/app/api/membership-cards/verify/route";

function toDbRows(flags: typeof DEFAULT_FEATURE_FLAGS = DEFAULT_FEATURE_FLAGS) {
  return flags.map((f) => ({
    id: f.id,
    key: f.key,
    nameAr: f.nameAr,
    nameNl: f.nameNl,
    nameEn: f.nameEn,
    category: f.category,
    isEnabled: f.isEnabled,
    isVisible: f.isVisible,
    routePath: f.routePath,
    apiPrefix: f.apiPrefix,
    sortOrder: f.sortOrder,
    description: f.description,
  }));
}

function withFlagOverrides(overrides: Record<string, { isEnabled: boolean; isVisible: boolean }>) {
  return toDbRows(
    DEFAULT_FEATURE_FLAGS.map((f) => (overrides[f.key] ? { ...f, ...overrides[f.key] } : f))
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  invalidateFeatureFlagsCache();
  mocks.findMany.mockImplementation(async () => toDbRows());
  mocks.upsert.mockResolvedValue({});
  mocks.findFirstCard.mockReset();
});

describe("Feature flags — defaults and DB-backed resolution", () => {
  it("keeps only the 6 core services enabled and visible by default", () => {
    const active = DEFAULT_FEATURE_FLAGS.filter((f) => f.isEnabled && f.isVisible).map((f) => f.key);
    expect(active.sort()).toEqual(
      ["discounts", "membership_card", "prayers", "pricing", "solidarity", "verify_card"].sort()
    );
    expect(new Set(DEFAULT_FEATURE_FLAGS.map((f) => f.key)).size).toBe(DEFAULT_FEATURE_FLAGS.length);
  });

  it("ships every postponed service disabled and hidden (including map & directory)", () => {
    const postponed = [
      "brief_scanner",
      "cv_builder",
      "inburgering",
      "jobs",
      "toeslagen_calculator",
      "spreekuur",
      "zzp",
      "besparen",
      "bazaar",
      "b2b",
      "academy",
      "cashback",
      "marktplaats",
      "map",
    ];
    for (const key of postponed) {
      const flag = DEFAULT_FEATURE_FLAGS.find((f) => f.key === key);
      expect(flag, `flag ${key} should exist`).toBeTruthy();
      expect(flag?.isEnabled).toBe(false);
      expect(flag?.isVisible).toBe(false);
    }
  });

  it("falls back to safe defaults when the database read fails", async () => {
    mocks.findMany.mockRejectedValue(new Error("db unavailable"));
    expect(await isFeatureEnabled("prayers")).toBe(true);
    expect(await isFeatureVisible("prayers")).toBe(true);
    expect(await isFeatureEnabled("bazaar")).toBe(false);
    expect(await isFeatureEnabled("map")).toBe(false);
  });

  it("caches DB rows and refreshes after invalidation", async () => {
    await getAllFeatureFlags();
    await getAllFeatureFlags();
    expect(mocks.findMany).toHaveBeenCalledTimes(1);

    invalidateFeatureFlagsCache();
    await getAllFeatureFlags();
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
  });

  it("honours database overrides for enabling a postponed service", async () => {
    mocks.findMany.mockResolvedValue(
      withFlagOverrides({ map: { isEnabled: true, isVisible: true } })
    );
    const snapshot = await getFeatureFlagsSnapshot();
    expect(snapshot.map.isEnabled).toBe(true);
    expect(snapshot.map.isVisible).toBe(true);
    expect(await isFeatureVisible("map")).toBe(true);
  });

  it("guardFeatureApi returns a clean 403 payload when the feature is disabled", async () => {
    const res = await guardFeatureApi("bazaar");
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body).toMatchObject({
      error: SERVICE_DISABLED_MESSAGE,
      message: SERVICE_DISABLED_MESSAGE,
      code: "FEATURE_DISABLED",
      featureKey: "bazaar",
    });
  });

  it("guardFeatureApi lets enabled features through", async () => {
    expect(await guardFeatureApi("prayers")).toBeNull();
    expect(await guardFeatureApi("verify_card")).toBeNull();
  });
});

describe("Membership card helpers", () => {
  it("formats sequential card numbers with Western digits", () => {
    expect(formatCardNumber(1, 2026)).toBe("SGN-2026-00001");
    expect(formatCardNumber(426, 2026)).toBe("SGN-2026-00426");
  });

  it("computes the next collision-free sequential number for the same year only", () => {
    expect(nextSequentialCardNumber([], 2026)).toBe("SGN-2026-00001");
    expect(
      nextSequentialCardNumber(["SGN-2026-00001", "SGN-2026-00004", "SGN-2025-00009"], 2026)
    ).toBe("SGN-2026-00005");
    expect(nextSequentialCardNumber([" sgn-2026-00007 "], 2026)).toBe("SGN-2026-00008");
  });

  it("normalizes membership types and statuses", () => {
    expect(normalizeCardMembershipType("founder")).toBe("مؤسس");
    expect(normalizeCardMembershipType("عادي")).toBe("عادي");
    expect(normalizeCardMembershipType("HONORARY")).toBe("فخري");
    expect(normalizeCardMembershipType("honor")).toBe("شرف");
    expect(normalizeCardMembershipType("unknown-value")).toBe("عادي");
    expect(normalizeCardMembershipType(undefined)).toBe("عادي");

    expect(normalizeCardStatus("suspended")).toBe("suspended");
    expect(normalizeCardStatus("expired")).toBe("expired");
    expect(normalizeCardStatus("whatever")).toBe("active");
  });

  it("generates unique, well-formed QR tokens", () => {
    const a = generateCardQrToken("SGN-2026-00001", "member-1");
    const b = generateCardQrToken("SGN-2026-00001", "member-1");
    expect(a).toMatch(/^SGNQR-[0-9A-F]{24}-[0-9A-F]{8}$/);
    expect(b).not.toBe(a);
  });

  it("formats UTC dates as YYYY-MM-DD and defaults expiry to one year", () => {
    expect(formatWesternDate(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-14");
    expect(formatWesternDate("not-a-date")).toBe("");
    expect(formatWesternDate(null)).toBe("");
    const now = new Date("2026-06-01T00:00:00Z");
    expect(formatWesternDate(defaultCardExpiryDate(now))).toBe("2027-06-01");
  });

  it("derives effective card status (suspension wins, then expiry)", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(getEffectiveCardStatus({ cardStatus: "active", expiryDate: "2027-01-01" }, now)).toBe("active");
    expect(getEffectiveCardStatus({ cardStatus: "suspended", expiryDate: "2027-01-01" }, now)).toBe("suspended");
    expect(getEffectiveCardStatus({ cardStatus: "active", expiryDate: "2026-12-14T11:59:59Z" }, now)).toBe("expired");
    expect(getEffectiveCardStatus({ cardStatus: "expired", expiryDate: "2027-01-01" }, now)).toBe("expired");
  });

  it("projects only safe public verification fields", () => {
    const base = {
      cardNumber: "SGN-2026-00001",
      cardStatus: "active",
      membershipType: "عادي",
      issueDate: new Date("2026-01-10T00:00:00Z"),
      expiryDate: new Date("2027-01-10T00:00:00Z"),
      member: { nameAr: "عضو تجريبي", nameNl: "Test Lid", status: "accepted" },
    };
    const now = new Date("2026-12-14T00:00:00Z");
    const active = toPublicCardVerification(base, now);
    expect(active).toEqual({
      valid: true,
      status: "active",
      cardNumber: "SGN-2026-00001",
      memberName: "عضو تجريبي",
      memberNameNl: "Test Lid",
      membershipType: "عادي",
      issueDate: "2026-01-10",
      expiryDate: "2027-01-10",
    });
    expect(Object.keys(active).sort()).toEqual(
      ["valid", "status", "cardNumber", "memberName", "memberNameNl", "membershipType", "issueDate", "expiryDate"].sort()
    );

    const notApproved = toPublicCardVerification(
      { ...base, member: { ...base.member, status: "pending" } },
      now
    );
    expect(notApproved.valid).toBe(false);
    expect(notApproved.status).toBe("suspended");
  });

  it("extracts verification codes from raw input, URL or QR token", () => {
    expect(extractVerificationCode("  SGN-2026-00001  ")).toBe("SGN-2026-00001");
    expect(extractVerificationCode("https://sy-nl.org/ar/verify-card?code=SGNQR-ABC")).toBe("SGNQR-ABC");
    expect(extractVerificationCode("https://sy-nl.org/verify-card?token=XYZ")).toBe("XYZ");
    expect(extractVerificationCode("#SGNQR-HASH")).toBe("SGNQR-HASH");
    expect(extractVerificationCode("   ")).toBe("");
  });
});

describe("Client-safe card display helpers", () => {
  it("computes status and formats dates without server-only modules", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(computeCardDisplayStatus("active", "2027-01-01", now)).toBe("active");
    expect(computeCardDisplayStatus("suspended", "2027-01-01", now)).toBe("suspended");
    expect(computeCardDisplayStatus("active", "2026-12-01", now)).toBe("expired");
    expect(formatCardDate("2026-12-14T10:00:00.000Z")).toBe("2026-12-14");
    expect(formatCardDate(null)).toBe("");
  });

  it("builds canonical verify URLs and QR image URLs", () => {
    const verifyUrl = buildCardVerifyUrl("https://sy-nl.org/", "ar", "SGN-2026-00001");
    expect(verifyUrl).toBe("https://sy-nl.org/ar/verify-card?code=SGN-2026-00001");
    expect(buildCardQrImageUrl(verifyUrl, 320)).toContain(encodeURIComponent(verifyUrl));
    expect(buildCardQrImageUrl(verifyUrl, 320)).toContain("size=320x320");
  });

  it("maps stored membership types to translation keys", () => {
    expect(CARD_TYPE_VALUES).toHaveLength(4);
    expect(cardTypeMessageKey("مؤسس")).toBe("typeFounder");
    expect(cardTypeMessageKey("REGULAR")).toBe("typeRegular");
    expect(cardTypeMessageKey("honorary")).toBe("typeHonorary");
    expect(cardTypeMessageKey("شرف")).toBe("typeHonor");
    expect(cardTypeMessageKey(null)).toBe("typeRegular");
  });
});

describe("GET/POST /api/membership-cards/verify", () => {
  const activeCardRow = {
    cardNumber: "SGN-2026-00001",
    qrToken: "SGNQR-PRIVATE-TOKEN",
    cardStatus: "active",
    membershipType: "عادي",
    issueDate: new Date("2026-01-10T00:00:00Z"),
    expiryDate: new Date("2099-01-01T00:00:00Z"),
    issuedBy: "admin-1",
    notes: "internal note",
    memberId: "m1",
    member: { nameAr: "عضو تجريبي", nameNl: "Test Lid", status: "accepted" },
  };

  it("returns only safe public fields for an active card (case-insensitive lookup)", async () => {
    mocks.findFirstCard.mockResolvedValue(activeCardRow);
    const res = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=sgn-2026-00001")
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      found: true,
      valid: true,
      status: "active",
      cardNumber: "SGN-2026-00001",
      memberName: "عضو تجريبي",
      expiryDate: "2099-01-01",
    });
    for (const forbidden of ["qrToken", "notes", "issuedBy", "memberId", "member"]) {
      expect(data).not.toHaveProperty(forbidden);
    }
    expect(JSON.stringify(data)).not.toContain("SGNQR-PRIVATE-TOKEN");
    expect(mocks.findFirstCard).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ cardNumber: "SGN-2026-00001" }]),
        }),
      })
    );
  });

  it("marks suspended and expired cards as not valid / not eligible", async () => {
    mocks.findFirstCard.mockResolvedValueOnce({ ...activeCardRow, cardStatus: "suspended" });
    const suspendedRes = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=SGN-2026-00001")
    );
    const suspended = await suspendedRes.json();
    expect(suspendedRes.status).toBe(200);
    expect(suspended.valid).toBe(false);
    expect(suspended.status).toBe("suspended");

    mocks.findFirstCard.mockResolvedValueOnce({
      ...activeCardRow,
      expiryDate: new Date("2020-01-01T00:00:00Z"),
    });
    const expiredRes = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=SGN-2026-00001")
    );
    const expired = await expiredRes.json();
    expect(expiredRes.status).toBe(200);
    expect(expired.valid).toBe(false);
    expect(expired.status).toBe("expired");
  });

  it("returns 404 for unknown cards and 400 for empty input", async () => {
    mocks.findFirstCard.mockResolvedValue(null);
    const notFoundRes = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=SGN-2026-99999")
    );
    expect(notFoundRes.status).toBe(404);
    expect(await notFoundRes.json()).toMatchObject({ found: false, valid: false, status: "not_found" });

    mocks.findFirstCard.mockClear();
    const emptyRes = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=")
    );
    expect(emptyRes.status).toBe(400);
    expect(mocks.findFirstCard).not.toHaveBeenCalled();
  });

  it("accepts a full QR verify URL via POST and extracts the token", async () => {
    mocks.findFirstCard.mockResolvedValue({ ...activeCardRow, qrToken: "SGNQR-ABC" });
    const res = await verifyCardPOST(
      new NextRequest("http://localhost/api/membership-cards/verify", {
        method: "POST",
        body: JSON.stringify({ code: "https://sy-nl.org/ar/verify-card?code=SGNQR-ABC" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    expect(mocks.findFirstCard).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ qrToken: "SGNQR-ABC" }]),
        }),
      })
    );
  });

  it("returns FEATURE_DISABLED 403 when verify_card is switched off", async () => {
    mocks.findMany.mockResolvedValue(
      withFlagOverrides({ verify_card: { isEnabled: false, isVisible: false } })
    );
    invalidateFeatureFlagsCache();
    const res = await verifyCardGET(
      new NextRequest("http://localhost/api/membership-cards/verify?code=SGN-2026-00001")
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "FEATURE_DISABLED", featureKey: "verify_card" });
    expect(mocks.findFirstCard).not.toHaveBeenCalled();
  });
});
