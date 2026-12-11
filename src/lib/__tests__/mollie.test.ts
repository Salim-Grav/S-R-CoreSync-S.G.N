import { describe, it, expect, vi } from "vitest";
import {
  classifyStatus,
  fetchMolliePayment,
  isMollieKeyConfigured,
  ledgerKey,
  parseAmount,
  parseLedger,
  parseWebhookPaymentId,
  paymentMetadata,
  type MolliePayment,
} from "@/lib/payments/mollie";

/**
 * سبب هذه الاختبارات: webhook الدفع **لا يجوز أن يثق بجسم الطلب**،
 * ولا أن يطبّق نفس الدفعة مرتين. التحقق الأمني ثابت هنا.
 */

describe("isMollieKeyConfigured", () => {
  it("يقبل test_/live_ ويرفض الفراغ والصيغ الخاطئة", () => {
    expect(isMollieKeyConfigured("test_abc123")).toBe(true);
    expect(isMollieKeyConfigured("live_abc123")).toBe(true);
    expect(isMollieKeyConfigured(" test_abc123 ")).toBe(true);
    expect(isMollieKeyConfigured("")).toBe(false);
    expect(isMollieKeyConfigured(null)).toBe(false);
    expect(isMollieKeyConfigured("random")).toBe(false);
    expect(isMollieKeyConfigured("test_")).toBe(false);
    expect(isMollieKeyConfigured("test_x y")).toBe(false);
  });
});

describe("parseWebhookPaymentId", () => {
  it("يقرأ id من form-encoded (صيغة Mollie)", () => {
    expect(parseWebhookPaymentId("id=tr_ABCdef123")).toBe("tr_ABCdef123");
    expect(parseWebhookPaymentId("id=tr_ABCdef123&foo=1")).toBe("tr_ABCdef123");
    expect(parseWebhookPaymentId("foo=1&id=tr_X9Y8z&bar=2")).toBe("tr_X9Y8z");
  });

  it("يقرأ id من JSON احتياطياً", () => {
    expect(parseWebhookPaymentId(JSON.stringify({ id: "tr_JSON42" }))).toBe("tr_JSON42");
  });

  it("يرفض أي شيء آخر (حقن، فراغ، id خاطئ)", () => {
    expect(parseWebhookPaymentId("")).toBeNull();
    expect(parseWebhookPaymentId(null)).toBeNull();
    expect(parseWebhookPaymentId("id=")).toBeNull();
    expect(parseWebhookPaymentId("id=tr_x id")).toBeNull();
    expect(parseWebhookPaymentId("id=tr_x;DROP TABLE")).toBeNull();
    expect(parseWebhookPaymentId("id=http://evil.test")).toBeNull();
    expect(parseWebhookPaymentId("id=tr_")).toBeNull();
    expect(parseWebhookPaymentId("id=Xtr_x")).toBeNull();
    expect(parseWebhookPaymentId("status=paid")).toBeNull();
    expect(parseWebhookPaymentId(JSON.stringify({ id: "nope" }))).toBeNull();
    expect(parseWebhookPaymentId(JSON.stringify({ id: 123 }))).toBeNull();
  });
});

describe("classifyStatus", () => {
  it("paid ← paid فقط", () => {
    expect(classifyStatus("paid")).toBe("paid");
    expect(classifyStatus("PAID")).toBe("paid");
    expect(classifyStatus("paid ".trim())).toBe("paid");
  });
  it("refunded/charged_back", () => {
    expect(classifyStatus("refunded")).toBe("refunded");
    expect(classifyStatus("charged_back")).toBe("refunded");
  });
  it("كل الحالات الأخرى ← ignored", () => {
    for (const s of ["open", "pending", "failed", "canceled", "cancelled", "expired", "", null, undefined]) {
      expect(classifyStatus(s)).toBe("ignored");
    }
  });
});

describe("parseAmount", () => {
  it("يحوّل النص العشري ويقرّب لمنزلتين", () => {
    expect(parseAmount("49.00")).toBe(49);
    expect(parseAmount("1")).toBe(1);
    expect(parseAmount("0.015")).toBe(0.02);
    expect(parseAmount("1.005")).toBe(1.01);
  });
  it("يرفض الفراغ والسالب والصفر وغير الرقمي", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount(undefined)).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("NaN")).toBeNull();
    expect(parseAmount("Infinity")).toBeNull();
  });
});

describe("paymentMetadata", () => {
  it("يستخرج userId/type/planId بأمان", () => {
    const payment: MolliePayment = {
      id: "tr_x",
      metadata: { userId: "u1", type: "donation", planId: "supporter", evil: "x" },
    };
    expect(paymentMetadata(payment)).toEqual({ userId: "u1", type: "donation", planId: "supporter" });
  });
  it("يفترض type=membership وبلا حقول غير نصية", () => {
    expect(paymentMetadata({ id: "tr_x" })).toEqual({ userId: null, type: "membership", planId: null });
    expect(paymentMetadata({ id: "tr_x", metadata: { userId: 5, type: null } } as MolliePayment)).toEqual({
      userId: null,
      type: "membership",
      planId: null,
    });
  });
});

describe("fetchMolliePayment", () => {
  it("يطلب GET من Mollie بالترويسة الصحيحة ويرجّع الدفعة", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchMock = vi.fn(async (url: any, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return { ok: true, json: async () => ({ id: "tr_A1", status: "paid", amount: { value: "1.00" } }) } as Response;
    });
    const payment = await fetchMolliePayment("tr_A1", "test_k", fetchMock as typeof fetch);
    expect(payment?.status).toBe("paid");
    expect(calls[0].url).toBe("https://api.mollie.com/v2/payments/tr_A1");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer test_k");
  });

  it("يرجّع null عند HTTP فاشل أو id مختلف أو مدخلات خاطئة", async () => {
    const okFetch = vi.fn(async () => ({ ok: false } as Response));
    expect(await fetchMolliePayment("tr_A1", "test_k", okFetch as typeof fetch)).toBeNull();

    const wrongIdFetch = vi.fn(async () => ({ ok: true, json: async () => ({ id: "tr_OTHER" }) } as Response));
    expect(await fetchMolliePayment("tr_A1", "test_k", wrongIdFetch as typeof fetch)).toBeNull();

    expect(await fetchMolliePayment("bad id", "test_k", okFetch as typeof fetch)).toBeNull();
    expect(await fetchMolliePayment("tr_A1", "not-a-key", okFetch as typeof fetch)).toBeNull();
  });

  it("يرجّع null عند خطأ شبكة", async () => {
    const rejectFetch = vi.fn(async () => {
      throw new Error("network down");
    });
    expect(await fetchMolliePayment("tr_A1", "test_k", rejectFetch as typeof fetch)).toBeNull();
  });
});

describe("ledger helpers", () => {
  it("ledgerKey", () => {
    expect(ledgerKey("tr_A1")).toBe("mollie:payment:tr_A1");
  });
  it("parseLedger", () => {
    expect(parseLedger(null)).toBeNull();
    expect(parseLedger("not json")).toBeNull();
    expect(parseLedger("{}")).toBeNull();
    expect(parseLedger(JSON.stringify({ status: "claimed" }))).toBeNull();
    const entry = { status: "paid", type: "donation", planId: null, amount: 5, donationId: "d1", at: "x" };
    expect(parseLedger(JSON.stringify(entry))).toEqual(entry);
  });
});
