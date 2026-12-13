import { describe, it, expect } from "vitest";
import {
  MEMBERSHIP_PLAN_IDS,
  MAX_MEMBERSHIP_YEARS,
  computeMembershipExpiry,
  daysRemaining,
  isMembershipPlan,
  membershipState,
  parseMembershipDate,
  planDurationDays,
  resolveMembershipUpdate,
} from "@/lib/membership";
import { MEMBERSHIP_PLANS } from "@/lib/payment-plans";

const NOW = new Date("2026-12-13T12:00:00.000Z");

describe("كتالوج الباقات", () => {
  it("كل باقة في وحدة العضوية لها سعر في كتالوج الدفع", () => {
    for (const plan of MEMBERSHIP_PLAN_IDS) {
      expect(MEMBERSHIP_PLANS[plan], `سعر ${plan}`).toBeTypeOf("number");
      expect(MEMBERSHIP_PLANS[plan]).toBeGreaterThan(0);
    }
  });

  it("isMembershipPlan ترفض أي نص آخر", () => {
    for (const plan of MEMBERSHIP_PLAN_IDS) expect(isMembershipPlan(plan)).toBe(true);
    for (const bad of ["vip", "admin", "", null, undefined, 5, {}]) expect(isMembershipPlan(bad)).toBe(false);
  });

  it("مدد الباقات: الشهري ٣٠ والسنة ٣٦٥", () => {
    expect(planDurationDays("supporter")).toBe(30);
    expect(planDurationDays("vip_monthly")).toBe(30);
    expect(planDurationDays("vip_yearly")).toBe(365);
    expect(planDurationDays("silver")).toBe(365);
    expect(planDurationDays("gold")).toBe(365);
  });
});

describe("حساب تاريخ الانتهاء", () => {
  it("يضيف مدة الباقة إلى تاريخ البداية", () => {
    expect(computeMembershipExpiry(NOW, "vip_monthly").toISOString()).toBe("2027-01-12T12:00:00.000Z");
    expect(computeMembershipExpiry(NOW, "vip_yearly").toISOString()).toBe("2027-12-13T12:00:00.000Z");
  });

  it("لا يعدّل تاريخ البداية الأصلي", () => {
    const start = new Date(NOW.getTime());
    computeMembershipExpiry(start, "gold");
    expect(start.toISOString()).toBe(NOW.toISOString());
  });
});

describe("membershipState + daysRemaining", () => {
  it("بلا باقة = none", () => {
    expect(membershipState(null, NOW)).toBe("none");
    expect(membershipState({}, NOW)).toBe("none");
    expect(daysRemaining({ plan: null }, NOW)).toBe(0);
  });

  it("باقة بتاريخ مستقبلي = active", () => {
    const member = { plan: "vip_monthly", membershipExpiresAt: "2027-01-12T12:00:00.000Z" };
    expect(membershipState(member, NOW)).toBe("active");
    expect(daysRemaining(member, NOW)).toBe(30);
  });

  it("باقة بتاريخ ماضٍ = expired وبلا أيام متبقية", () => {
    const member = { plan: "vip_monthly", membershipExpiresAt: "2026-11-01T00:00:00.000Z" };
    expect(membershipState(member, NOW)).toBe("expired");
    expect(daysRemaining(member, NOW)).toBe(0);
  });

  it("باقة بلا تاريخ انتهاء تُعتبر منتهية (لا ثقة بحقل ناقص)", () => {
    expect(membershipState({ plan: "gold" }, NOW)).toBe("expired");
  });

  it("تاريخ غير صالح يُعتبر منتهياً", () => {
    expect(membershipState({ plan: "gold", membershipExpiresAt: "not-a-date" }, NOW)).toBe("expired");
  });
});

describe("parseMembershipDate", () => {
  it("يقبل YYYY-MM-DD ويجعله نهاية اليوم بتوقيت UTC", () => {
    const d = parseMembershipDate("2027-03-05");
    expect(d?.toISOString()).toBe("2027-03-05T23:59:59.000Z");
  });

  it("يقبل ISO كامل", () => {
    expect(parseMembershipDate("2027-03-05T10:00:00.000Z")?.toISOString()).toBe("2027-03-05T10:00:00.000Z");
  });

  it("يرفض الفارغ والنص غير الصالح", () => {
    expect(parseMembershipDate("")).toBeNull();
    expect(parseMembershipDate("  ")).toBeNull();
    expect(parseMembershipDate("2027-13-45")).toBeNull();
    expect(parseMembershipDate(42)).toBeNull();
    expect(parseMembershipDate(null)).toBeNull();
  });
});

describe("resolveMembershipUpdate — مدخلات الإدارة", () => {
  it("تفعيل باقة بلا تاريخ يحسب الانتهاء من مدة الباقة", () => {
    const r = resolveMembershipUpdate({ plan: "vip_monthly" }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.plan).toBe("vip_monthly");
    expect(r.data.membershipStartedAt?.toISOString()).toBe(NOW.toISOString());
    expect(r.data.membershipExpiresAt?.toISOString()).toBe("2027-01-12T12:00:00.000Z");
  });

  it("يحترم التاريخ الصريح", () => {
    const r = resolveMembershipUpdate({ plan: "gold", membershipExpiresAt: "2027-06-30" }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.membershipExpiresAt?.toISOString()).toBe("2027-06-30T23:59:59.000Z");
  });

  it("يقبل اسم الباقة بحروف كبيرة أو مسافات", () => {
    const r = resolveMembershipUpdate({ plan: "  GOLD " }, NOW);
    expect(r.ok && r.data.plan).toBe("gold");
  });

  it("إلغاء العضوية: null / \"\" / none تصفّر الحقول الثلاثة", () => {
    for (const plan of [null, "", "none"]) {
      const r = resolveMembershipUpdate({ plan }, NOW);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.data).toEqual({ plan: null, membershipStartedAt: null, membershipExpiresAt: null });
    }
  });

  it("يرفض باقة غير معروفة", () => {
    const r = resolveMembershipUpdate({ plan: "platinum" }, NOW);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe("unknown_plan");
  });

  it("يرفض تاريخاً غير صالح", () => {
    const r = resolveMembershipUpdate({ plan: "gold", membershipExpiresAt: "31/02/2027" }, NOW);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe("invalid_expiry");
  });

  it("يرفض تاريخاً أبعد من السقف المسموح", () => {
    const far = new Date(NOW.getTime());
    far.setFullYear(far.getFullYear() + MAX_MEMBERSHIP_YEARS + 1);
    const r = resolveMembershipUpdate({ plan: "gold", membershipExpiresAt: far.toISOString() }, NOW);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe("expiry_too_far");
  });

  it("يقبل تاريخاً ماضياً (تفعيل أرشيفي) ويصنّفه منتهياً", () => {
    const r = resolveMembershipUpdate({ plan: "silver", membershipExpiresAt: "2025-01-01" }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(membershipState(r.data, NOW)).toBe("expired");
  });
});
