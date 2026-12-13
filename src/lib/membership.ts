/**
 * العضوية المدفوعة (VIP / باقات الأعمال).
 *
 * 🚨 لماذا؟ كان الدفع يُسجَّل (تبرّعاً أو طلب تحويل بنكي) ثم **لا شيء**:
 * لا يوجد أي حقل على `Member` يحمل الباقة أو تاريخ انتهائها، فلا يمكن للإدارة
 * تفعيل عضوية ولا للمستخدم رؤية حالته. ربط الباقات بصلاحيات فعلية يبدأ من هنا.
 *
 * المبدأ: التفعيل **يدوي** من الإدارة بعد وصول التحويل (الدفع الإلكتروني مؤجَّل)،
 * لكن القواعد (الباقات المسموحة، مدة كل باقة، تاريخ الانتهاء، حالة العضوية)
 * تُحسب في مكان واحد قابل للاختبار — لا نصوص مبعثرة في الواجهات.
 *
 * ملاحظة: هذه الوحدة نقية (بلا قاعدة بيانات) لتُختبَر مباشرة.
 */

/** معرّفات الباقات المسموحة — يجب أن تطابق مفاتيح `MEMBERSHIP_PLANS` في `payment-plans.ts`. */
export const MEMBERSHIP_PLAN_IDS = ["supporter", "vip_monthly", "vip_yearly", "silver", "gold"] as const;

export type MembershipPlanId = (typeof MEMBERSHIP_PLAN_IDS)[number];

/** مدة كل باقة بالأيام. الشهري ٣٠ يوماً، والباقي سنوي. */
const PLAN_DURATION_DAYS: Record<MembershipPlanId, number> = {
  supporter: 30,
  vip_monthly: 30,
  vip_yearly: 365,
  silver: 365,
  gold: 365,
};

/** أقصى مدة تفعيل مسموحة (حماية من خطأ إدخال تاريخ بعيد جداً). */
export const MAX_MEMBERSHIP_YEARS = 5;

export function isMembershipPlan(value: unknown): value is MembershipPlanId {
  return typeof value === "string" && (MEMBERSHIP_PLAN_IDS as readonly string[]).includes(value);
}

export function planDurationDays(plan: MembershipPlanId): number {
  return PLAN_DURATION_DAYS[plan];
}

/** تاريخ انتهاء الباقة انطلاقاً من بدايتها. */
export function computeMembershipExpiry(start: Date, plan: MembershipPlanId): Date {
  const end = new Date(start.getTime());
  end.setDate(end.getDate() + planDurationDays(plan));
  return end;
}

export type MembershipState = "active" | "expired" | "none";

/** هل العضوية فعّالة الآن؟ (الباقة موجودة + تاريخ انتهاء في المستقبل) */
export function membershipState(
  member: { plan?: string | null; membershipExpiresAt?: Date | string | null } | null | undefined,
  now: Date = new Date()
): MembershipState {
  if (!member?.plan) return "none";
  const expires = member.membershipExpiresAt ? new Date(member.membershipExpiresAt) : null;
  if (!expires || Number.isNaN(expires.getTime())) return "expired";
  return expires.getTime() > now.getTime() ? "active" : "expired";
}

/** عدد الأيام المتبقية (٠ إذا انتهت أو لم توجد). */
export function daysRemaining(
  member: { plan?: string | null; membershipExpiresAt?: Date | string | null } | null | undefined,
  now: Date = new Date()
): number {
  if (!member || membershipState(member, now) !== "active") return 0;
  const expires = new Date(member.membershipExpiresAt as Date | string);
  return Math.max(0, Math.ceil((expires.getTime() - now.getTime()) / 86_400_000));
}

/** يتحقق من تاريخ ISO صالح (يُقبل `YYYY-MM-DD` أيضاً). */
export function parseMembershipDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  // YYYY-MM-DD: نعتبره منتصف ليل UTC لتفادي انزياح المناطق الزمنية
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59.000Z`) : new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export type MembershipUpdate =
  | {
      ok: true;
      data: { plan: MembershipPlanId | null; membershipStartedAt: Date | null; membershipExpiresAt: Date | null };
    }
  | { ok: false; error: "unknown_plan" | "invalid_expiry" | "expiry_too_far" };

/**
 * يترجم مدخلات الإدارة إلى تحديث آمن على `Member`.
 *
 * - `plan: null` أو `""` أو `"none"` ⇒ **إلغاء العضوية** (تصفير الحقول الثلاثة).
 * - باقة معروفة بلا تاريخ ⇒ تاريخ محسوب من مدة الباقة بدءاً من الآن.
 * - باقة معروفة بتاريخ صريح ⇒ يُحترم التاريخ (مع سقف `MAX_MEMBERSHIP_YEARS`).
 * - باقة غير معروفة ⇒ رفض (لا نكتب نصاً عشوائياً في قاعدة البيانات).
 */
export function resolveMembershipUpdate(
  input: { plan?: unknown; membershipExpiresAt?: unknown },
  now: Date = new Date()
): MembershipUpdate {
  const rawPlan = typeof input.plan === "string" ? input.plan.trim().toLowerCase() : input.plan;

  if (rawPlan === null || rawPlan === undefined || rawPlan === "" || rawPlan === "none") {
    return {
      ok: true,
      data: { plan: null, membershipStartedAt: null, membershipExpiresAt: null },
    };
  }

  if (!isMembershipPlan(rawPlan)) return { ok: false, error: "unknown_plan" };
  const plan = rawPlan;

  let expires: Date;
  if (input.membershipExpiresAt === undefined || input.membershipExpiresAt === null || input.membershipExpiresAt === "") {
    expires = computeMembershipExpiry(now, plan);
  } else {
    const parsed = parseMembershipDate(input.membershipExpiresAt);
    if (!parsed) return { ok: false, error: "invalid_expiry" };
    expires = parsed;
  }

  const maxDate = new Date(now.getTime());
  maxDate.setFullYear(maxDate.getFullYear() + MAX_MEMBERSHIP_YEARS);
  if (expires.getTime() > maxDate.getTime()) return { ok: false, error: "expiry_too_far" };

  return {
    ok: true,
    data: { plan, membershipStartedAt: now, membershipExpiresAt: expires },
  };
}
