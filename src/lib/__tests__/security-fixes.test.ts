import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({
  prisma: {
    partnerStore: { create: vi.fn(), findMany: vi.fn() },
    course: { create: vi.fn(), findMany: vi.fn() },
    bazaarItem: { create: vi.fn(), findMany: vi.fn() },
    comment: { create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
    post: { findUnique: vi.fn() },
    notification: { create: vi.fn() },
    user: { findUnique: vi.fn() },
    member: { findUnique: vi.fn() },
    memberDocument: { create: vi.fn(), findMany: vi.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { signPdfDownloadToken, verifyPdfDownloadToken } from "../mobile-token";
import { POST as partnersPOST } from "@/app/api/partners/route";
import { POST as coursesPOST } from "@/app/api/courses/route";
import { POST as bazaarPOST } from "@/app/api/bazaar/route";
import { POST as commentsPOST } from "@/app/api/comments/route";
import { GET as userGET } from "@/app/api/user/[id]/route";
import { POST as vaultPOST } from "@/app/api/member/vault/route";

const mockedSession = vi.mocked(getServerSession);

function postJSON(url: string, body: unknown) {
  return new NextRequest(url, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedSession.mockResolvedValue(null as any);
  process.env.MOBILE_TOKEN_SECRET = "security-fixes-test-secret";
});

describe("PDF scoped download tokens", () => {
  it("verifies only for the matching memberId and rejects expired/other-member tokens", () => {
    const dl = signPdfDownloadToken("u1", "m1", 60);
    expect(verifyPdfDownloadToken(dl, "m1")).toBe("u1");
    expect(verifyPdfDownloadToken(dl, "m2")).toBeNull();
    expect(verifyPdfDownloadToken(signPdfDownloadToken("u1", "m1", -5), "m1")).toBeNull();
  });
});

describe("Role checks on public-catalog creation routes", () => {
  it("blocks regular member from POST /api/partners", async () => {
    mockedSession.mockResolvedValue({ user: { id: "u1", role: "member" } } as any);
    const res = await partnersPOST(postJSON("http://localhost/api/partners", { nameAr: "A" }));
    expect(res.status).toBe(403);
  });

  it("blocks regular member from POST /api/courses", async () => {
    mockedSession.mockResolvedValue({ user: { id: "u1", role: "member" } } as any);
    const res = await coursesPOST(postJSON("http://localhost/api/courses", { title: "C" }));
    expect(res.status).toBe(403);
  });

  it("forces isActive=false when a regular member creates a bazaar item", async () => {
    mockedSession.mockResolvedValue({ user: { id: "u1", role: "member" } } as any);
    vi.mocked((prisma as any).bazaarItem.create).mockResolvedValue({ id: "b1", isActive: false });
    const res = await bazaarPOST(
      postJSON("http://localhost/api/bazaar", {
        titleAr: "أكلة",
        titleNl: "Eten",
        category: "food",
        producerName: "Test",
        city: "Amsterdam",
        price: 15,
        unit: "piece",
        whatsapp: "31612345678",
      })
    );
    expect(res.status).toBe(201);
    expect((prisma as any).bazaarItem.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isActive: false }) })
    );
  });
});

describe("Comments userId spoofing prevention", () => {
  it("ignores spoofed userId from request body when unauthenticated", async () => {
    vi.mocked((prisma as any).comment.create).mockResolvedValue({ id: "c1" });
    vi.mocked((prisma as any).post.findUnique).mockResolvedValue({ slug: "s1", authorId: null });
    const res = await commentsPOST(
      postJSON("http://localhost/api/comments", {
        postId: "p1",
        author: "Guest",
        content: "Hello",
        userId: "admin-user-id",
      })
    );
    expect(res.status).toBe(200);
    expect((prisma as any).comment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: null }) })
    );
  });
});

describe("User profile 1-to-1 member normalization", () => {
  it("returns the member object directly rather than undefined", async () => {
    vi.mocked((prisma as any).user.findUnique).mockResolvedValue({
      id: "u1",
      name: "Ali",
      members: { id: "m1", status: "accepted", showInPublicProfile: true },
    });
    const res = await userGET(new NextRequest("http://localhost/api/user/u1"), {
      params: Promise.resolve({ id: "u1" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.member).toEqual({ id: "m1", status: "accepted", showInPublicProfile: true });
  });
});

describe("Vault URL validation (SSRF / XSS guard)", () => {
  it("rejects javascript: and non-https URLs in POST /api/member/vault", async () => {
    mockedSession.mockResolvedValue({ user: { id: "u1", role: "member" } } as any);
    vi.mocked((prisma as any).member.findUnique).mockResolvedValue({ id: "m1" });
    const res1 = await vaultPOST(
      postJSON("http://localhost/api/member/vault", {
        title: "doc",
        fileUrl: "javascript:alert(1)",
      })
    );
    expect(res1.status).toBe(400);

    const res2 = await vaultPOST(
      postJSON("http://localhost/api/member/vault", {
        title: "doc",
        fileUrl: "http://169.254.169.254/latest/meta-data/",
      })
    );
    expect(res2.status).toBe(400);
  });
});
