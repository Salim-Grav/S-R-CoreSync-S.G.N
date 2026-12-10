/**
 * كتالوج المبالغ المسموح بها لمسارات الدفع.
 *
 * 🚨 لماذا؟ كان `POST /api/payments/create-checkout` يأخذ `amount` من جسم الطلب
 * ويُرسله إلى Mollie كما هو، فيستطيع أي شخص دفع 0.01 € لاشتراك قيمته 49 €.
 * الآن المبلغ يُشتقّ على الخادم من `planId`، والتبرّعات الحرة تُقيَّد بحدود.
 */

/** أسعار الباقات (EUR) — مطابقة لما هو معروض في صفحة /pricing. */
export const MEMBERSHIP_PLANS: Record<string, number> = {
  supporter: 2.99, // SGN VIP — شهري
  vip_monthly: 2.99,
  vip_yearly: 29.0,
  silver: 15.0, // باقة الأعمال الفضية
  gold: 49.0, // باقة الأعمال الذهبية
};

/** حدود التبرّع الحر (EUR). */
export const MIN_DONATION = 1;
export const MAX_DONATION = 5000;

export type ResolvedAmount =
  | { ok: true; amount: number }
  | { ok: false; error: "unknown_plan" | "invalid_amount" };

/**
 * يحسم المبلغ النهائي على الخادم:
 * - العضوية: من الكتالوج فقط (أي `amount` من العميل يُتجاهل).
 * - التبرّع: مبلغ العميل بعد تقييده بين الحد الأدنى والأعلى.
 */
export function resolveAmount(type: string, planId: string, clientAmount: unknown): ResolvedAmount {
  if (type === "donation") {
    const parsed = typeof clientAmount === "number" ? clientAmount : parseFloat(String(clientAmount ?? ""));
    if (!Number.isFinite(parsed) || parsed <= 0) return { ok: false, error: "invalid_amount" };
    return { ok: true, amount: Math.min(Math.max(parsed, MIN_DONATION), MAX_DONATION) };
  }

  const plan = MEMBERSHIP_PLANS[planId];
  if (!plan) return { ok: false, error: "unknown_plan" };
  return { ok: true, amount: plan };
}

/** صيغة Mollie: سلسلة بمنزلتين عشريتين. */
export function formatAmount(amount: number): string {
  return amount.toFixed(2);
}
