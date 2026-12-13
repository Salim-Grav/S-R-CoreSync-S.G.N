import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockFindMany = vi.fn();
const mockGetSessionUser = vi.fn();
const mockGetUserAuthContext = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    post: {
      findMany: (...args: any[]) => mockFindMany(...args),
    },
  },
}));

vi.mock("@/lib/mobile-auth", () => ({
  getSessionUser: (...args: any[]) => mockGetSessionUser(...args),
}));

vi.mock("@/lib/server-permissions", () => ({
  getUserAuthContext: (...args: any[]) => mockGetUserAuthContext(...args),
}));

vi.mock("fs/promises", () => ({
  readdir: vi.fn().mockResolvedValue(["community-album-1.jpg"]),
}));

import { GET } from "@/app/api/uploads/route";

describe("GET /api/uploads — تخصيص معرض الصور لنشاطات الجالية فقط", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSessionUser.mockResolvedValue(null);
    mockGetUserAuthContext.mockResolvedValue(null);
  });

  it("queries only published community posts ordered by newest and blocks external RSS posts", async () => {
    mockFindMany.mockResolvedValue([
      {
        id: "p1",
        title: "لقاء الجالية السنوي في أمستردام",
        slug: "sgn-meeting",
        image: "/images/event.jpg",
        category: "فعاليات",
        newsCategory: "community",
        createdAt: new Date("2026-12-10T10:00:00Z"),
      },
      {
        id: "p2",
        title: "خبر شريك خارجي لا يجب أن يظهر",
        slug: "partner-rss",
        image: "/images/partner.jpg",
        category: "أخبار هولندا",
        newsCategory: "partner_general",
        createdAt: new Date("2026-12-11T10:00:00Z"),
      },
    ]);

    const res = await GET(new NextRequest("http://localhost/api/uploads?locale=ar&scope=community"));
    const body = await res.json();

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          published: true,
          locale: "ar",
          newsCategory: "community",
        }),
        orderBy: { createdAt: "desc" },
      })
    );

    const urls = body.map((x: any) => x.url);
    expect(urls).toContain("/images/event.jpg");
    expect(urls).toContain("/uploads/community-album-1.jpg");
    expect(urls).not.toContain("/images/partner.jpg");
  });

  it("does not allow unauthenticated callers to bypass community filter with scope=all", async () => {
    mockFindMany.mockResolvedValue([]);

    await GET(new NextRequest("http://localhost/api/uploads?locale=ar&scope=all"));

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          newsCategory: "community",
        }),
      })
    );
  });

  it("allows admins with scope=all to inspect all media in dashboard", async () => {
    mockGetSessionUser.mockResolvedValue({ id: "u-admin", role: "admin" });
    mockFindMany.mockResolvedValue([]);

    await GET(new NextRequest("http://localhost/api/uploads?locale=ar&scope=all"));

    const callWhere = mockFindMany.mock.calls[0][0].where;
    expect(callWhere.newsCategory).toBeUndefined();
  });
});
