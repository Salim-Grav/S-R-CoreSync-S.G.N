import crypto from "crypto";
import { safeEqualStrings } from "@/lib/secure-secret";

export const PARTNER_COOKIE_NAME = "sgn_partner_verify";
export const PARTNER_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 ساعة
const MIN_CODE_LENGTH = 8;

/**
 * سر توقيع كوكي جلسة الشريك. يُفضّل ضبط PARTNER_VERIFY_SECRET، وإلا نستخدم
 * سر التطبيق الموجود (NEXTAUTH_SECRET / ENCRYPTION_SECRET) لتفادي إعداد إضافي.
 */
function getSigningSecret(): string | null {
  const raw =
    process.env.PARTNER_VERIFY_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.ENCRYPTION_SECRET;
  const secret = (raw || "").trim();
  return secret.length >= 16 ? secret : null;
}

/**
 * رموز وصول الشركاء المهيأة في البيئة: PARTNER_VERIFY_CODES مفصولة بفواصل.
 * كل رمز يجب ألا يقل عن 8 أحرف (الرموز الأقصر تُتجاهل).
 */
export function getConfiguredPartnerCodes(): string[] {
  return (process.env.PARTNER_VERIFY_CODES || "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c.length >= MIN_CODE_LENGTH);
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

/** مقارنة رمز الشريك مع الرموز المهيأة عبر تجزئة ثابتة الطول ومقارنة زمنية آمنة. */
export function isPartnerVerifyCodeValid(input: string): boolean {
  const candidate = input.trim();
  if (candidate.length < MIN_CODE_LENGTH) return false;
  const candidateHash = sha256(candidate);
  let matched = false;
  for (const code of getConfiguredPartnerCodes()) {
    if (safeEqualStrings(candidateHash, sha256(code))) matched = true;
  }
  return matched;
}

function signPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/** ينشئ قيمة كوكي جلسة شريك موقعة تنتهي بعد PARTNER_SESSION_TTL_SECONDS. */
export function createPartnerVerifyToken(nowMs: number = Date.now()): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;
  const exp = Math.floor(nowMs / 1000) + PARTNER_SESSION_TTL_SECONDS;
  const payload = `v1.${exp}`;
  return `${payload}.${signPayload(payload, secret)}`;
}

/** يتحقق من صحة توقيع كوكي جلسة الشريك وأنها لم تنته بعد. */
export function verifyPartnerVerifyToken(
  token: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!token) return false;
  const secret = getSigningSecret();
  if (!secret) return false;

  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return false;

  const payload = `v1.${parts[1]}`;
  const expected = signPayload(payload, secret);
  return safeEqualStrings(parts[2], expected);
}
