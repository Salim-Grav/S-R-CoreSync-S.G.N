import { describe, it, expect, vi, beforeEach } from "vitest";

const mockMemberFindUnique = vi.fn();
const mockMemberFindFirst = vi.fn();
const mockMemberUpdate = vi.fn();
const mockMemberFindMany = vi.fn();
const mockUserFindUnique = vi.fn();
const mockUserFindFirst = vi.fn();
const mockUserFindMany = vi.fn();
const mockUserUpdate = vi.fn();
const mockUserCreate = vi.fn();
const mockBoardFindMany = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    member: {
      findUnique: (...args: any[]) => mockMemberFindUnique(...args),
      findFirst: (...args: any[]) => mockMemberFindFirst(...args),
      update: (...args: any[]) => mockMemberUpdate(...args),
      findMany: (...args: any[]) => mockMemberFindMany(...args),
    },
    user: {
      findUnique: (...args: any[]) => mockUserFindUnique(...args),
      findFirst: (...args: any[]) => mockUserFindFirst(...args),
      findMany: (...args: any[]) => mockUserFindMany(...args),
      update: (...args: any[]) => mockUserUpdate(...args),
      create: (...args: any[]) => mockUserCreate(...args),
    },
    boardMember: {
      findMany: (...args: any[]) => mockBoardFindMany(...args),
    },
  },
}));

vi.mock("next-auth", () => ({
  getServerSession: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/auth", () => ({
  authOptions: {},
}));

import {
  formatMembershipNumber,
  resolveProvinceCode,
  syncMemberApproval,
} from "../member-activation";
import {
  getCachedProvinceStats,
  invalidateProvinceStatsCache,
} from "../province-stats-cache";
import { normalizeBoardCategory, sanitizeBoardInput } from "../board-admin";
import { GET as getBoard } from "@/app/api/board/route";

describe("Membership linking, sequential numbering & province map stats (#6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateProvinceStatsCache();
  });

  it("maps Dutch provinces and cities to ISO province codes", () => {
    expect(resolveProvinceCode("Noord-Holland")).toBe("NL-NH");
    expect(resolveProvinceCode("جنوب هولندا")).toBe("NL-ZH");
    expect(resolveProvinceCode("", "Eindhoven")).toBe("NL-NB");
  });

  it("formats sequential SGN membership numbers cleanly", () => {
    expect(formatMembershipNumber(1)).toBe("SGN-0001");
    expect(formatMembershipNumber(42)).toBe("SGN-0042");
  });

  it("activates linked User, sets provinceCode & sequential membershipNumber on approval", async () => {
    mockMemberFindUnique.mockResolvedValue({
      id: "m1",
      memberNumber: null,
      nameAr: "أحمد محمد",
      nameNl: "Ahmad Mohammad",
      email: "ahmad@example.com",
      whatsapp: "+31612345678",
      nlProvincie: "Noord-Holland",
      nlCity: "Amsterdam",
      status: "pending",
      userId: "u1",
    });
    mockMemberFindFirst.mockResolvedValue({ memberNumber: 24 });
    mockUserFindMany.mockResolvedValue([{ membershipNumber: "SGN-0024" }]);
    mockUserFindUnique.mockResolvedValue({ id: "u1", membershipNumber: null });
    mockUserFindFirst.mockResolvedValue(null);
    mockUserUpdate.mockResolvedValue({});
    mockMemberUpdate.mockResolvedValue({});

    const res = await syncMemberApproval({ memberId: "m1", nextStatus: "accepted" });

    expect(res).toEqual({
      memberNumber: 25,
      membershipNumber: "SGN-0025",
      provinceCode: "NL-NH",
      status: "active",
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: expect.objectContaining({
        status: "active",
        provinceCode: "NL-NH",
        membershipNumber: "SGN-0025",
      }),
    });
    expect(mockMemberUpdate).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { memberNumber: 25, userId: "u1" },
    });
  });

  it("counts ONLY approved/active members in province map stats (pending excluded)", async () => {
    mockMemberFindMany.mockResolvedValue([
      {
        nlProvincie: "Utrecht",
        nlCity: "Utrecht",
        user: { provinceCode: "NL-UT", status: "active" },
      },
    ]);
    mockUserFindMany.mockResolvedValue([]);

    const stats = await getCachedProvinceStats();

    expect(mockMemberFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: { in: ["accepted", "active"] } },
      })
    );
    expect(stats.total).toBe(1);
    expect(stats.byCode["NL-UT"]).toBe(1);
    expect(stats.byCode["NL-NH"]).toBe(0);
  });
});

describe("Leadership restructuring & honored contributors (#7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes and sanitizes board category and displayOrder", () => {
    expect(normalizeBoardCategory("honored_contributors")).toBe("honored_contributors");
    expect(normalizeBoardCategory("other")).toBe("current_board");

    const sanitized = sanitizeBoardInput({
      nameAr: "أحمد الحرفي",
      category: "honored_contributors",
      displayOrder: "2",
    });
    expect(sanitized.category).toBe("honored_contributors");
    expect(sanitized.displayOrder).toBe(2);
  });

  it("returns current_board first and honored_contributors sorted by displayOrder", async () => {
    mockBoardFindMany.mockResolvedValue([
      {
        id: "b1",
        nameAr: "أحمد الحرفي",
        nameEn: "Ahmad Alharfi",
        image: "/images/board/Ahmad_Al_Herafi.jpg",
        titleAr: "عضو مؤسس ومساهم متميز",
        titleEn: "Founding Member & Distinguished Contributor",
        isFounder: true,
        isLicensing: false,
        committees: "[]",
        bioPoints: "[]",
        website: null,
        kvkNumber: "96718943",
        email: null,
        phone: null,
        userId: null,
        role: "member",
        category: "honored_contributors",
        displayOrder: 2,
        invitedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "b2",
        nameAr: "عبد المنعم الشامان",
        nameEn: "Abdul Munim Al Chaman",
        image: "/images/board/abdulmunim_chaman.png",
        titleAr: "رئيس مجلس الإدارة",
        titleEn: "President",
        isFounder: true,
        isLicensing: false,
        committees: "[]",
        bioPoints: "[]",
        website: null,
        kvkNumber: "96718943",
        email: null,
        phone: null,
        userId: null,
        role: "admin",
        category: "current_board",
        displayOrder: 1,
        invitedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const res = await getBoard();
    const list = await res.json();

    expect(list[0].category).toBe("current_board");
    expect(list[0].nameEn).toBe("Abdul Munim Al Chaman");
    expect(list[1].category).toBe("honored_contributors");
    expect(list[1].nameEn).toBe("Ahmad Alharfi");
  });
});
