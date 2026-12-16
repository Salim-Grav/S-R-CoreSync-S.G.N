import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/feature-flags", () => ({ guardFeatureApi: vi.fn(async () => null) }));
vi.mock("@/lib/mobile-auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    member: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    memberView: { create: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}));

import { getSessionUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/db";
import { GET as directoryGET } from "@/app/api/members/directory/route";
import { GET as servicesGET } from "@/app/api/members/services/route";
import { GET as userGET } from "@/app/api/user/[id]/route";
import { GET as memberGET } from "@/app/api/member/[id]/route";

const mockedViewer = vi.mocked(getSessionUser);

beforeEach(() => {
  vi.clearAllMocks();
  mockedViewer.mockResolvedValue(null as any);
  vi.mocked(prisma.member.count).mockResolvedValue(0 as any);
  vi.mocked(prisma.member.update).mockResolvedValue({} as any);
  vi.mocked(prisma.memberView.create).mockResolvedValue({} as any);
});

describe("Public privacy guards", () => {
  it("directory select never requests birth year, gender, email, WhatsApp or internal notes", async () => {
    vi.mocked(prisma.member.findMany).mockResolvedValue([] as any);
    const res = await directoryGET(new NextRequest("http://localhost/api/members/directory?limit=10"));
    expect(res.status).toBe(200);

    const select = vi.mocked(prisma.member.findMany).mock.calls[0][0]?.select as Record<string, unknown>;
    for (const field of ["birthYear", "gender", "email", "whatsapp", "notes", "encryptedIdCard", "userId"]) {
      expect(select).not.toHaveProperty(field);
    }
  });

  it("services hide WhatsApp and userId from guests", async () => {
    vi.mocked(prisma.member.findMany).mockResolvedValue([
      { id: "m1", nameAr: "عضو", nameNl: "Lid", serviceReviews: [{ rating: 4 }] } as any,
    ]);
    const res = await servicesGET(new NextRequest("http://localhost/api/members/services"));
    const data = await res.json();

    const select = vi.mocked(prisma.member.findMany).mock.calls[0][0]?.select as Record<string, unknown>;
    expect(select).not.toHaveProperty("whatsapp");
    expect(select).not.toHaveProperty("userId");
    expect(data.members[0]).not.toHaveProperty("whatsapp");
    expect(data.members[0]).not.toHaveProperty("userId");
  });

  it("services may reveal WhatsApp to a signed-in viewer but never the internal userId", async () => {
    mockedViewer.mockResolvedValue({ id: "viewer-1" } as any);
    vi.mocked(prisma.member.findMany).mockResolvedValue([
      { id: "m1", nameAr: "عضو", nameNl: "Lid", whatsapp: "31612345678", serviceReviews: [] } as any,
    ]);
    const res = await servicesGET(new NextRequest("http://localhost/api/members/services"));
    const data = await res.json();

    const select = vi.mocked(prisma.member.findMany).mock.calls[0][0]?.select as Record<string, unknown>;
    expect(select.whatsapp).toBe(true);
    expect(select).not.toHaveProperty("userId");
    expect(data.members[0].whatsapp).toBe("31612345678");
    expect(data.members[0]).not.toHaveProperty("userId");
  });

  it("public user profile does not expose role, email or password fields", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "u1",
      name: "Ali",
      image: null,
      bio: null,
      location: null,
      website: null,
      _count: { posts: 0 },
      posts: [],
      members: null,
    } as any);
    const res = await userGET(new NextRequest("http://localhost/api/user/u1"), {
      params: Promise.resolve({ id: "u1" }),
    });
    const data = await res.json();

    const select = vi.mocked(prisma.user.findUnique).mock.calls[0][0]?.select as Record<string, unknown>;
    expect(select).not.toHaveProperty("role");
    expect(select).not.toHaveProperty("email");
    expect(select).not.toHaveProperty("password");
    expect(data).not.toHaveProperty("role");
    expect(data).not.toHaveProperty("email");
    expect(data).not.toHaveProperty("password");
  });

  it("public member profile never selects or returns the membership QR secret", async () => {
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: "m1",
      memberNumber: 1,
      nameAr: "عضو",
      nameNl: "Lid",
      nlProvincie: "Noord-Holland",
      nlCity: "Amsterdam",
      educationLevel: null,
      profession: null,
      skills: null,
      expNl: null,
      expOutside: null,
      createdAt: new Date(),
      isCvPublic: true,
      isServiceProvider: false,
      serviceDescription: null,
      membershipCard: {
        cardNumber: "SGN-1",
        issueDate: new Date(),
        expiryDate: null,
        membershipType: "free",
        cardStatus: "active",
      },
    } as any);
    const res = await memberGET(new NextRequest("http://localhost/api/member/m1"), {
      params: Promise.resolve({ id: "m1" }),
    });
    const data = await res.json();

    const select = vi.mocked(prisma.member.findUnique).mock.calls[0][0]?.select as any;
    expect(select.membershipCard.select).not.toHaveProperty("qrToken");
    expect(data.membershipCard).not.toHaveProperty("qrToken");
  });

  it("hides CV details when the member has not made the CV public", async () => {
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: "m1",
      nameAr: "عضو",
      nameNl: "Lid",
      educationLevel: "Master",
      profession: "Engineer",
      skills: "TypeScript",
      expNl: "5 years",
      expOutside: "3 years",
      isCvPublic: false,
      membershipCard: null,
    } as any);
    const res = await memberGET(new NextRequest("http://localhost/api/member/m1"), {
      params: Promise.resolve({ id: "m1" }),
    });
    const data = await res.json();

    for (const field of ["educationLevel", "profession", "skills", "expNl", "expOutside"]) {
      expect(data[field]).toBeNull();
    }
  });
});
