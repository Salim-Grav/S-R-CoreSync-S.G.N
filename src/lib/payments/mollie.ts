/**
 * منطق Mollie النقي (بلا قاعدة بيانات) — قابل للاختبار.
 *
 * 🚨 لماذا؟ `create-checkout` كان يمرّر `webhookUrl: ${SITE_URL}/api/payments/webhook`
 * وهذا المسار **لم يكن موجوداً أصلاً** (404)، فالدفعات لا تُؤكَّد أبداً ولا يُسجَّل
 * أي تبرّع مدفوع. والأهم: لا يجوز أبداً الوثوق بحالة الدفع القادمة في جسم الطلب —
 * Mullen يرسل `id` فقط، فنتحقّق بإعادة جلب الدفعة من Mollie.
 */

export type MolliePayment = {
  id?: string;
  status?: string;
  amount?: { value?: string; currency?: string } | null;
  metadata?: Record<string, unknown> | null;
  paidAt?: string | null;
};

export type PaymentOutcome = "paid" | "refunded" | "ignored";

const MOLLIE_API = "https://api.mollie.com/v2/payments";
const PAYMENT_ID_PATTERN = /^tr_[A-Za-z0-9]+$/;

/** هل مفتاح Mollie مضبوط بصيغة صالحة (test_ / live_)؟ */
export function isMollieKeyConfigured(key: string | null | undefined): key is string {
  if (!key) return false;
  return /^(test|live)_\S+$/.test(key.trim());
}

/**
 * يستخرج معرّف الدفعة من جسم الـwebhook.
 * Mollie يرسل `application/x-www-form-urlencoded` بالشكل `id=tr_xxx`،
 * لكن نقبل JSON أيضاً حتى لا ينكسر إن غيّرت المنصّة الصيغة.
 */
export function parseWebhookPaymentId(body: string | null | undefined): string | null {
  if (!body) return null;
  const trimmed = body.trim();
  if (!trimmed) return null;

  try {
    const id = new URLSearchParams(trimmed).get("id");
    if (id && PAYMENT_ID_PATTERN.test(id.trim())) return id.trim();
  } catch {
    /* ليست form-encoded */
  }

  try {
    const parsed = JSON.parse(trimmed);
    const id = typeof parsed?.id === "string" ? parsed.id.trim() : null;
    if (id && PAYMENT_ID_PATTERN.test(id)) return id;
  } catch {
    /* ليست JSON */
  }

  return null;
}

/** تصنيف حالة الدفع كما تصل من Mollie API (لا من جسم الطلب). */
export function classifyStatus(status: string | null | undefined): PaymentOutcome {
  switch ((status ?? "").trim().toLowerCase()) {
    case "paid":
      return "paid";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return "ignored";
  }
}

/**
 * "49.00" ← 49 ؛ أي قيمة غير رقمية أو سالبة أو صفر ← null
 * تقريب لمنزلتين عشريتين (half-up) على النص الخام لتفادي عيوب الفاصلة العائمة
 * (مثلاً `Math.round(1.005 * 100)` = 100 في JS).
 */
export function parseAmount(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  let raw: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    raw = String(value);
  } else {
    raw = value.trim();
  }
  if (!raw) return null;

  const match = raw.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return null;

  const wholePart = match[1];
  const fracPart = match[2] ?? "";
  const keep = fracPart.slice(0, 2).padEnd(2, "0");
  const roundDigit = Number.parseInt(fracPart[2] ?? "0", 10);

  const wholeNumber = Number(wholePart);
  if (!Number.isSafeInteger(wholeNumber)) return null;

  let cents = wholeNumber * 100 + Number(keep);
  if (roundDigit >= 5) cents += 1;
  if (cents <= 0) return null;
  return cents / 100;
}

/** بيانات التعريف التي كتبناها عند إنشاء الدفعة (userId/type/planId). */
export function paymentMetadata(payment: MolliePayment): {
  userId: string | null;
  type: string;
  planId: string | null;
} {
  const meta = payment.metadata ?? {};
  const pick = (key: string): string | null => {
    const value = (meta as Record<string, unknown>)[key];
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  return {
    userId: pick("userId"),
    type: pick("type") ?? "membership",
    planId: pick("planId"),
  };
}

/**
 * يجلب الدفعة من Mollie بمفتاح الـAPI. يرجّع null عند أي فشل شبكي/HTTP
 * ليعيد المستدعي 5xx ويترك Mollie تعيد المحاولة (لا نعتمد على الجسم).
 */
export async function fetchMolliePayment(
  paymentId: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<MolliePayment | null> {
  if (!PAYMENT_ID_PATTERN.test(paymentId) || !isMollieKeyConfigured(apiKey)) return null;
  try {
    const res = await fetchImpl(`${MOLLIE_API}/${paymentId}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as MolliePayment;
    if (!data || typeof data !== "object") return null;
    // لا نثق بمعرّف مختلف عن الذي طلبناه
    if (data.id && data.id !== paymentId) return null;
    return data;
  } catch {
    return null;
  }
}

/** مفتاح سجل المعالجة في AppSetting (يمنع تطبيق نفس الدفعة مرتين). */
export function ledgerKey(paymentId: string): string {
  return `mollie:payment:${paymentId}`;
}

export type LedgerEntry = {
  status: "paid" | "refunded";
  type: string;
  planId: string | null;
  amount: number | null;
  donationId: string | null;
  at: string;
};

export function parseLedger(raw: string | null | undefined): LedgerEntry | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.status !== "paid" && parsed.status !== "refunded") return null;
    return parsed as LedgerEntry;
  } catch {
    return null;
  }
}
