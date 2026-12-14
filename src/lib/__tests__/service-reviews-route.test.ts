import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

const guardMock = vi.hoisted(() => vi.fn(async (): Promise<null | Response> => null));
vi.mock("@/lib/feature-flags", () => ({ guardFeatureApi: guardMock }));

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

vi.mock("@/lib/db", () => ({
  prisma: {
    member: { findUnique: vi.fn() },
    serviceReview: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

vi.mock("@/lib/rate-limit", () => ({
  createSharedRateLimiter: () => ({
    isLimited: async () => false,
    getResetTime: async () => Date.now() + 60_000,
  }),
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { POST as reviewPOST, GET as reviewGET } from "@/app/api/members/services/[id]/reviews/route";
import { normalizeRating, normalizeComment, MAX_COMMENT_LENGTH } from "@/lib/reviews";

const db = prisma as unknown as {
  member: { findUnique: ReturnType<typeof vi.fn> };
  serviceReview: {
    findFirst: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
};

const sessionMock = getServerSession as unknown as ReturnType<typeof vi.fn>;
const params = Promise.resolve({ id: "svc1" });

function postJSON(body: unknown) {
  return new NextRequest("http://localhost/api/members/services/svc1/reviews", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  guardMock.mockReset();
  guardMock.mockResolvedValue(null);
  sessionMock.mockReset();
  sessionMock.mockResolvedValue({ user: { id: "u1" } });

  db.member.findUnique.mockReset();
  db.serviceReview.findFirst.mockReset();
  db.serviceReview.findMany.mockReset();
  db.serviceReview.create.mockReset();
  db.serviceReview.update.mockReset();

  db.member.findUnique.mockResolvedValue({ userId: "owner1", isServiceProvider: true });
  db.serviceReview.findFirst.mockResolvedValue(null);
  db.serviceReview.findMany.mockResolvedValue([]);
  db.serviceReview.create.mockResolvedValue({ id: "r1", rating: 4 });
  db.serviceReview.update.mockResolvedValue({ id: "r0", rating: 5 });
});

describe("normalizeRating — قواعد التقييم", () => {
  it.each([
    [1, 1],
    [5, 5],
    ["4", 4],
    [3.0, 3],
  ])("%s → %s", (input, expected) => {
    expect(normalizeRating(input)).toBe(expected);
  });

  it.each([[0], [6], [-3], [9999], [2.5], ["abc"], [null], [undefined], [NaN], [Infinity]])(
    "يرفض %s",
    (input) => {
      expect(normalizeRating(input)).toBeNull();
    }
  );

  it("ينظّف نص التقييم ويقصّ الزائد", () => {
    expect(normalizeComment("  رائع  ")).toBe("رائع");
    expect(normalizeComment("   ")).toBeNull();
    expect(normalizeComment(123)).toBeNull();
    expect(normalizeComment("x".repeat(MAX_COMMENT_LENGTH + 50))).toHaveLength(MAX_COMMENT_LENGTH);
  });
});

describe("POST /api/members/services/[id]/reviews", () => {
  it("يرفض غير المسجّلين", async () => {
    sessionMock.mockResolvedValue(null);
    const res = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(res.status).toBe(401);
    expect(db.serviceReview.create).not.toHaveBeenCalled();
  });

  it("يرفض تقييماً خارج ١…٥", async () => {
    const res = await reviewPOST(postJSON({ rating: 9999 }), { params });
    expect(res.status).toBe(400);
    expect(db.serviceReview.create).not.toHaveBeenCalled();
  });

  it("يرفض التقييم على عضو غير موجود أو غير مزوّد خدمة", async () => {
    db.member.findUnique.mockResolvedValue(null);
    const res = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(res.status).toBe(404);

    db.member.findUnique.mockResolvedValue({ userId: "owner1", isServiceProvider: false });
    const res2 = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(res2.status).toBe(404);
  });

  it("يمنع تقييم المستخدم لخدمته", async () => {
    db.member.findUnique.mockResolvedValue({ userId: "u1", isServiceProvider: true });
    const res = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(res.status).toBe(400);
    expect(db.serviceReview.create).not.toHaveBeenCalled();
  });

  it("ينشئ تقييماً واحداً صحيحاً", async () => {
    const res = await reviewPOST(postJSON({ rating: 4, comment: " ممتاز " }), { params });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.updated).toBe(false);
    expect(db.serviceReview.create.mock.calls[0][0].data).toMatchObject({
      serviceId: "svc1",
      reviewerId: "u1",
      rating: 4,
      comment: "ممتاز",
    });
  });

  it("يحدّث التقييم السابق بدل تكراره", async () => {
    db.serviceReview.findFirst.mockResolvedValue({ id: "r0" });
    const res = await reviewPOST(postJSON({ rating: 5 }), { params });
    const data = await res.json();
    expect(data.updated).toBe(true);
    expect(db.serviceReview.update).toHaveBeenCalledOnce();
    expect(db.serviceReview.create).not.toHaveBeenCalled();
  });

  it("لا يكشف تفاصيل قاعدة البيانات عند الخطأ", async () => {
    db.serviceReview.create.mockRejectedValue(new Error("SQLITE_CONSTRAINT: UNIQUE failed"));
    const res = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error).not.toContain("SQLITE");
  });
});

describe("GET /api/members/services/[id]/reviews", () => {
  it("يرجّع التقييمات بسقف ١٠٠", async () => {
    const req = new NextRequest("http://localhost/api/members/services/svc1/reviews");
    const res = await reviewGET(req, { params });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.reviews)).toBe(true);
    expect(db.serviceReview.findMany.mock.calls[0][0].take).toBe(100);
  });
});

describe("حماية تقييمات الخدمات بمفتاح map", () => {
  it("يستدعي guardFeatureApi('map') في GET وPOST", async () => {
    await reviewGET(new NextRequest("http://localhost/api/members/services/svc1/reviews"), { params });
    expect(guardMock).toHaveBeenCalledWith("map");
    guardMock.mockClear();
    await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(guardMock).toHaveBeenCalledWith("map");
  });

  it("يعيد رد المنع (403) من البوابة كما هو دون لمس قاعدة البيانات", async () => {
    const { NextResponse } = await import("next/server");
    guardMock.mockResolvedValue(
      NextResponse.json({ code: "FEATURE_DISABLED", featureKey: "map" }, { status: 403 })
    );
    const getRes = await reviewGET(
      new NextRequest("http://localhost/api/members/services/svc1/reviews"),
      { params }
    );
    expect(getRes.status).toBe(403);
    const postRes = await reviewPOST(postJSON({ rating: 5 }), { params });
    expect(postRes.status).toBe(403);
    expect(db.serviceReview.findMany).not.toHaveBeenCalled();
    expect(db.serviceReview.create).not.toHaveBeenCalled();
  });
});
