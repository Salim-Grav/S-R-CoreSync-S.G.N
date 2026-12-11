import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db", () => ({
  prisma: {
    appSetting: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    donation: { create: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    notification: { createMany: vi.fn() },
  },
}));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { prisma } from "@/lib/db";
import { POST as webhookPOST, GET as webhookGET } from "@/app/api/payments/webhook/route";

const db = prisma as unknown as {
  appSetting: { findUnique: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  donation: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  user: { findUnique: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
  notification: { createMany: ReturnType<typeof vi.fn> };
};

const ORIGINAL_ENV = { ...process.env };

function postForm(body: string) {
  return new NextRequest("http://localhost/api/payments/webhook", {
    method: "POST",
    body,
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
}

function molliePaid(overrides: Record<string, unknown> = {}) {
  return {
    id: "tr_TEST1",
    status: "paid",
    amount: { value: "49.00", currency: "EUR" },
    metadata: { userId: null, type: "membership", planId: "gold" },
    ...overrides,
  };
}

function stubMollie(payment: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, json: async () => payment } as Response))
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.MOLLIE_API_KEY = "test_abc123";
  db.appSetting.findUnique.mockResolvedValue(null);
  db.appSetting.create.mockResolvedValue({});
  db.appSetting.update.mockResolvedValue({});
  db.appSetting.delete.mockResolvedValue({});
  db.donation.create.mockResolvedValue({ id: "don1" });
  db.donation.update.mockResolvedValue({});
  db.user.findUnique.mockResolvedValue(null);
  db.user.findMany.mockResolvedValue([{ id: "admin1" }]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...ORIGINAL_ENV };
});

describe("POST /api/payments/webhook — حماية", () => {
  it("503 بلا مفتاح Mollie", async () => {
    delete process.env.MOLLIE_API_KEY;
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    expect(res.status).toBe(503);
    expect(db.appSetting.findUnique).not.toHaveBeenCalled();
  });

  it("503 إذا كان المفتاح غير صالح", async () => {
    process.env.MOLLIE_API_KEY = "garbage";
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    expect(res.status).toBe(503);
  });

  it("400 عند id مفقود أو خاطئ", async () => {
    stubMollie(molliePaid());
    for (const body of ["", "id=", "id=evil", "status=paid", "id=tr_X; rm -rf"]) {
      const res = await webhookPOST(postForm(body));
      expect(res.status).toBe(400);
    }
  });

  it("502 عند فشل التحقق من Mollie", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false } as Response)));
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    expect(res.status).toBe(502);
  });

  it("يتجاهل أي حالة في الجسم — المصدر هو Mollie API", async () => {
    // جسم الطلب يحاول الإبلاغ عن paid، لكن Mollie يقول pending
    stubMollie(molliePaid({ status: "pending" }));
    const res = await webhookPOST(postForm("id=tr_TEST1&status=paid&amount=99999"));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.handled).toBe(false);
    expect(db.donation.create).not.toHaveBeenCalled();
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });

  it("GET → 405", async () => {
    const res = await webhookGET();
    expect(res.status).toBe(405);
  });
});

describe("POST /api/payments/webhook — دفعة مؤكَّدة", () => {
  it("membership paid → سجل + إشعار الإدارة بعد التأكيد", async () => {
    stubMollie(molliePaid());
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.handled).toBe(true);
    expect(data.donationId).toBeNull();
    expect(db.donation.create).not.toHaveBeenCalled();
    expect(db.appSetting.create).toHaveBeenCalledOnce();
    expect(db.appSetting.create.mock.calls[0][0].data.key).toBe("mollie:payment:tr_TEST1");
    expect(db.appSetting.update).toHaveBeenCalledOnce();
    const ledger = JSON.parse(db.appSetting.update.mock.calls[0][0].data.value);
    expect(ledger).toMatchObject({ status: "paid", type: "membership", planId: "gold", amount: 49 });
    expect(db.notification.createMany).toHaveBeenCalledOnce();
    const notifs = db.notification.createMany.mock.calls[0][0].data;
    expect(notifs[0].userId).toBe("admin1");
    expect(notifs[0].link).toBe("/dashboard/v2/finance");
    expect(notifs[0].message).toContain("٤٩.٠٠");
  });

  it("donation paid → تبرّع مدفوع بالمبلغ الحقيقي من Mollie فقط", async () => {
    stubMollie(
      molliePaid({
        amount: { value: "7.50", currency: "EUR" },
        metadata: { userId: "u1", type: "donation", planId: null },
      })
    );
    db.user.findUnique.mockResolvedValue({ name: "Test", email: "t@x.test" });
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    const data = await res.json();
    expect(data.donationId).toBe("don1");
    const created = db.donation.create.mock.calls[0][0].data;
    expect(created).toMatchObject({
      name: "Test",
      email: "t@x.test",
      amount: 7.5,
      currency: "EUR",
      paymentMethod: "mollie",
      status: "paid",
    });
    expect(created.amount).not.toBe(99999);
  });

  it("donation paid بلا userId → تبرّع باسم موثوق لا اسم من الجسم", async () => {
    stubMollie(molliePaid({ amount: { value: "1.00" }, metadata: { type: "donation" } }));
    const res = await webhookPOST(postForm("id=tr_TEST1&name=Hacker&amount=5000"));
    expect(res.status).toBe(200);
    const created = db.donation.create.mock.calls[0][0].data;
    expect(created.name).toBe("Mollie");
    expect(created.amount).toBe(1);
  });

  it("duplicate: نفس الدفعة لا تُطبَّق مرتين", async () => {
    stubMollie(molliePaid({ metadata: { type: "donation" } }));
    db.appSetting.findUnique.mockResolvedValue({
      key: "mollie:payment:tr_TEST1",
      value: JSON.stringify({ status: "paid", type: "donation", donationId: "don1", at: "x" }),
    });
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    const data = await res.json();
    expect(data.duplicate).toBe(true);
    expect(db.donation.create).not.toHaveBeenCalled();
    expect(db.notification.createMany).not.toHaveBeenCalled();
    expect(db.appSetting.create).not.toHaveBeenCalled();
  });

  it("فشل المعالجة → تحرير الحجز + 503 لإعادة المحاولة", async () => {
    stubMollie(molliePaid({ amount: { value: "5.00" }, metadata: { type: "donation" } }));
    db.donation.create.mockRejectedValue(new Error("db down"));
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    expect(res.status).toBe(503);
    expect(db.appSetting.delete).toHaveBeenCalledWith({ where: { key: "mollie:payment:tr_TEST1" } });
  });
});

describe("POST /api/payments/webhook — استرداد", () => {
  it("refunded بعد paid → تبرّع refunded + سجل", async () => {
    stubMollie(molliePaid({ status: "refunded" }));
    db.appSetting.findUnique.mockResolvedValue({
      key: "mollie:payment:tr_TEST1",
      value: JSON.stringify({ status: "paid", type: "donation", donationId: "don1", at: "x" }),
    });
    const res = await webhookPOST(postForm("id=tr_TEST1"));
    const data = await res.json();
    expect(data.handled).toBe(true);
    expect(db.donation.update).toHaveBeenCalledWith({ where: { id: "don1" }, data: { status: "refunded" } });
  });

  it("refunded حالة مكررة → no-op", async () => {
    stubMollie(molliePaid({ status: "refunded" }));
    db.appSetting.findUnique.mockResolvedValue({
      key: "mollie:payment:tr_TEST1",
      value: JSON.stringify({ status: "refunded", type: "donation", donationId: "don1", at: "x" }),
    });
    await webhookPOST(postForm("id=tr_TEST1"));
    expect(db.donation.update).not.toHaveBeenCalled();
  });

  it("charged_back → refunded", async () => {
    stubMollie(molliePaid({ status: "charged_back" }));
    db.appSetting.findUnique.mockResolvedValue({
      key: "mollie:payment:tr_TEST1",
      value: JSON.stringify({ status: "paid", type: "donation", donationId: "don1", at: "x" }),
    });
    await webhookPOST(postForm("id=tr_TEST1"));
    expect(db.donation.update).toHaveBeenCalled();
  });
});
