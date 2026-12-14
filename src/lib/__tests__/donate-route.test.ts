import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db", () => ({
  prisma: {
    donation: { create: vi.fn() },
    user: { findMany: vi.fn() },
    notification: { createMany: vi.fn() },
  },
}));

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

// بوابة الخدمة (solidarity) مغلقة افتراضياً وتُختبر في feature-flags-membership.test.ts —
// هنا نمرّر الطلب لاختبار منطق التبرع نفسه.
vi.mock("@/lib/feature-flags", () => ({
  guardFeatureApi: vi.fn(async () => null),
}));

vi.mock("@/lib/rate-limit", () => ({
  createSharedRateLimiter: () => ({
    isLimited: async () => false,
    getResetTime: async () => Date.now() + 60_000,
  }),
}));

import { prisma } from "@/lib/db";
import { POST as donatePOST } from "@/app/api/donate/route";

const db = prisma as unknown as {
  donation: { create: ReturnType<typeof vi.fn> };
  user: { findMany: ReturnType<typeof vi.fn> };
  notification: { createMany: ReturnType<typeof vi.fn> };
};

function postJSON(body: unknown) {
  return new NextRequest("http://localhost/api/donate", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  db.donation.create.mockReset();
  db.user.findMany.mockReset();
  db.notification.createMany.mockReset();
  db.donation.create.mockResolvedValue({ id: "don1" });
  db.user.findMany.mockResolvedValue([{ id: "a1" }, { id: "a2" }]);
  db.notification.createMany.mockResolvedValue({ count: 2 });
});

describe("POST /api/donate — بيانات الحساب البنكي", () => {
  it("يرجّع الحساب الحقيقي للمؤسسة لا IBAN وهمياً", async () => {
    const res = await donatePOST(postJSON({ name: "أحمد", amount: 25 }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.bankDetails.iban).toBe("NL90 ABNA 0148 7498 95");
    expect(data.bankDetails.bankName).toBe("ABN AMRO Bank N.V.");
    expect(data.bankDetails.bic).toBe("ABNANL2A");
    expect(data.bankDetails.accountHolder).toContain("Stichting");
    expect(data.bankDetails.iban).not.toContain("NL13INGB0001234567");
  });

  it("يخزّن المبلغ بعد حسابه على الخادم", async () => {
    await donatePOST(postJSON({ name: "Sara", amount: "12.5" }));
    expect(db.donation.create.mock.calls[0][0].data.amount).toBe(12.5);
  });

  it("يقصّ المبلغ الصغير إلى الحد الأدنى ويرفض غير الصالح", async () => {
    await donatePOST(postJSON({ name: "Sara", amount: 0.01 }));
    expect(db.donation.create.mock.calls[0][0].data.amount).toBe(1);

    const bad = await donatePOST(postJSON({ name: "Sara", amount: -5 }));
    expect(bad.status).toBe(400);
    expect(db.donation.create).toHaveBeenCalledTimes(1);
  });

  it("يرفض الاسم الفارغ", async () => {
    const res = await donatePOST(postJSON({ name: "   ", amount: 10 }));
    expect(res.status).toBe(400);
    expect(db.donation.create).not.toHaveBeenCalled();
  });

  it("يرفض البريد غير الصالح", async () => {
    const res = await donatePOST(postJSON({ name: "Sara", amount: 10, email: "not-an-email" }));
    expect(res.status).toBe(400);
    expect(db.donation.create).not.toHaveBeenCalled();
  });

  it("يرفض الرسالة الأطول من الحد", async () => {
    const res = await donatePOST(postJSON({ name: "Sara", amount: 10, message: "x".repeat(1001) }));
    expect(res.status).toBe(400);
    expect(db.donation.create).not.toHaveBeenCalled();
  });

  it("لا يثق بـpaymentMethod القادم من العميل", async () => {
    await donatePOST(postJSON({ name: "Sara", amount: 10, paymentMethod: "mollie" }));
    expect(db.donation.create.mock.calls[0][0].data.paymentMethod).toBe("bank");
    expect(db.donation.create.mock.calls[0][0].data.status).toBe("pending");
  });

  it("يشعر كل المدراء باستعلام واحد", async () => {
    await donatePOST(postJSON({ name: "Sara", amount: 10 }));
    expect(db.notification.createMany).toHaveBeenCalledOnce();
    expect(db.notification.createMany.mock.calls[0][0].data).toHaveLength(2);
  });
});
