import { describe, it, expect } from "vitest";
import { MEMBERSHIP_PLANS, MIN_DONATION, MAX_DONATION, resolveAmount } from "@/lib/payment-plans";

/**
 * هذه الاختبارات تقفل الرابط بين صفحة /pricing ومسار /api/payments/create-checkout:
 * أي planId ترسله الصفحة يجب أن يكون موجوداً في كتالوج الخادم، والمبلغ يُحسم هنا لا في العميل.
 */
describe("payment-plans — بطاقات /pricing", () => {
  it.each([
    ["vip_monthly", 2.99],
    ["vip_yearly", 29.0],
    ["silver", 15.0],
    ["gold", 49.0],
  ])("خطة %s = %s €", (planId, expected) => {
    const resolved = resolveAmount("membership", planId, undefined);
    expect(resolved).toEqual({ ok: true, amount: expected });
    expect(MEMBERSHIP_PLANS[planId]).toBe(expected);
  });

  it("يتجاهل amount القادم من العميل للباقات (لا دفع 0.01 € لباقة 49 €)", () => {
    expect(resolveAmount("membership", "gold", 0.01)).toEqual({ ok: true, amount: 49.0 });
  });

  it("يرفض باقة غير معروفة", () => {
    expect(resolveAmount("membership", "diamond", 10)).toEqual({ ok: false, error: "unknown_plan" });
  });
});

describe("payment-plans — التبرّع الحر", () => {
  it("يقبل مبلغاً صالحاً", () => {
    expect(resolveAmount("donation", "", 25)).toEqual({ ok: true, amount: 25 });
  });

  it("يقيّد المبلغ بين الحد الأدنى والأعلى", () => {
    expect(resolveAmount("donation", "", 0.2)).toEqual({ ok: true, amount: MIN_DONATION });
    expect(resolveAmount("donation", "", 999999)).toEqual({ ok: true, amount: MAX_DONATION });
  });

  it("يرفض المبلغ غير الصالح", () => {
    expect(resolveAmount("donation", "", 0)).toEqual({ ok: false, error: "invalid_amount" });
    expect(resolveAmount("donation", "", "abc")).toEqual({ ok: false, error: "invalid_amount" });
    expect(resolveAmount("donation", "", null)).toEqual({ ok: false, error: "invalid_amount" });
  });
});
