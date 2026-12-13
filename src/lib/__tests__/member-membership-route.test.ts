import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

vi.mock("@/lib/db", () => ({
  prisma: {
    member: { update: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/email", () => ({ sendStatusChangeEmail: vi.fn() }));
vi.mock("@/lib/whatsapp", () => ({ sendMemberStatusWhatsApp: vi.fn() }));
vi.mock("@/lib/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { PATCH } from "@/app/api/members/[id]/route";

const db = prisma as unknown as {
  member: { update: ReturnType<typeof vi.fn> };
  user: { findUnique: ReturnType<typeof vi.fn> };
};
const sessionMock = getServerSession as unknown as ReturnType<typeof vi.fn>;

const params = Promise.resolve({ id: "m1" });

function patch(body: unknown) {
  return new NextRequest("http://localhost/api/members/m1", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  sessionMock.mockReset();
  db.member.update.mockReset();
  db.user.findUnique.mockReset();

  sessionMock.mockResolvedValue({ user: { id: "admin1", role: "admin" } });
  db.member.update.mockImplementation(async ({ data }: any) => ({ id: "m1", nameAr: "عضو", ...data }));
});

describe("PATCH /api/members/[id] — العضوية المدفوعة", () => {
  it("يرفض غير المشرف", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u1", role: "member" } });
    const res = await PATCH(patch({ plan: "gold" }), { params });
    expect(res.status).toBe(401);
    expect(db.member.update).not.toHaveBeenCalled();
  });

  it("يفعّل باقة معروفة ويحسب تاريخ الانتهاء على الخادم", async () => {
    const res = await PATCH(patch({ plan: "vip_monthly" }), { params });
    expect(res.status).toBe(200);
    const data = db.member.update.mock.calls[0][0].data;
    expect(data.plan).toBe("vip_monthly");
    expect(data.membershipStartedAt).toBeInstanceOf(Date);
    expect(data.membershipExpiresAt).toBeInstanceOf(Date);
    // الشهري = ٣٠ يوماً من الآن
    const diffDays = Math.round((data.membershipExpiresAt - data.membershipStartedAt) / 86_400_000);
    expect(diffDays).toBe(30);
  });

  it("يحترم التاريخ الصريح القادم من المشرف", async () => {
    await PATCH(patch({ plan: "gold", membershipExpiresAt: "2027-05-01" }), { params });
    const data = db.member.update.mock.calls[0][0].data;
    expect(new Date(data.membershipExpiresAt).toISOString()).toBe("2027-05-01T23:59:59.000Z");
  });

  it("يرفض باقة غير معروفة بلا أي كتابة", async () => {
    const res = await PATCH(patch({ plan: "platinum" }), { params });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeTruthy();
    expect(db.member.update).not.toHaveBeenCalled();
  });

  it("يرفض تاريخاً غير صالح", async () => {
    const res = await PATCH(patch({ plan: "gold", membershipExpiresAt: "not-a-date" }), { params });
    expect(res.status).toBe(400);
    expect(db.member.update).not.toHaveBeenCalled();
  });

  it("يلغي العضوية عند plan=none", async () => {
    await PATCH(patch({ plan: "none" }), { params });
    const data = db.member.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ plan: null, membershipStartedAt: null, membershipExpiresAt: null });
  });

  it("لا يلمس العضوية عند تعديل بيانات عادية", async () => {
    await PATCH(patch({ profession: "مهندس" }), { params });
    const data = db.member.update.mock.calls[0][0].data;
    expect(data.profession).toBe("مهندس");
    expect("plan" in data).toBe(false);
    expect("membershipExpiresAt" in data).toBe(false);
  });

  it("يبقي الحقول الأخرى تعمل مع العضوية في نفس الطلب", async () => {
    await PATCH(patch({ plan: "silver", profession: "محاسب" }), { params });
    const data = db.member.update.mock.calls[0][0].data;
    expect(data.plan).toBe("silver");
    expect(data.profession).toBe("محاسب");
  });
});
