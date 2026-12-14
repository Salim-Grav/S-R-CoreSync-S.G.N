import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

/** مدة صلاحية توكن إثبات الملكية الصادر بعد نجاح التحقق من رمز OTP. */
export const OTP_VERIFICATION_TTL_MS = 20 * 60_000;

export type OtpVerificationChannel = "whatsapp" | "email";

export interface OtpVerificationResult {
  identifier: string;
  channel: OtpVerificationChannel;
}

export interface ResolvedOtpVerification extends OtpVerificationResult {
  id: string;
}

/**
 * توحيد صيغة معرّف OTP (هاتف أو بريد) حتى يتطابق ما أُرسل إليه الرمز
 * مع ما يُدخله المستخدم لاحقًا في الطلب (مسافات/شرطات/أقواس/حالة الأحرف).
 */
export function normalizeOtpIdentifier(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!value) return "";
  if (value.includes("@")) return value;
  return value.replace(/[\s\-().]/g, "");
}

/** قناة التحقق تُستنتج من شكل المعرّف: يحتوي @ ⇒ بريد، وإلا ⇒ واتساب. */
export function otpChannelFor(identifier: string): OtpVerificationChannel {
  return normalizeOtpIdentifier(identifier).includes("@") ? "email" : "whatsapp";
}

/** هاش التوكن (SHA-256) — التوكن الخام لا يُخزَّن في قاعدة البيانات إطلاقًا. */
export function hashOtpVerificationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * يُصدر توكن إثبات ملكية عشوائيًا (32 بايت) بعد نجاح /api/otp/verify،
 * ويخزّن هاشه فقط مع مدة صلاحية قصيرة على صف الرمز نفسه، ويُعلّم الرمز
 * مستخدمًا في نفس الكتابة الذرّية.
 */
export async function issueOtpVerificationToken(otpId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + OTP_VERIFICATION_TTL_MS);
  await prisma.otpCode.update({
    where: { id: otpId },
    data: {
      used: true,
      verifiedAt: new Date(),
      tokenHash: hashOtpVerificationToken(token),
      tokenExpiresAt: expiresAt,
    },
  });
  return { token, expiresAt };
}

/**
 * يتحقق من توكن إثبات الملكية دون استهلاكه:
 * - التوكن موجود وغير مستهلك وغير منتهي الصلاحية.
 * - معرّف الرمز (هاتف/بريد) يطابق أحد معرّفات الطلب (الهاتف أو البريد المُقدَّمين).
 */
export async function resolveOtpVerification(params: {
  token: unknown;
  identifiers: unknown[];
}): Promise<ResolvedOtpVerification | null> {
  const token = typeof params.token === "string" ? params.token.trim() : "";
  if (!token || token.length < 32 || token.length > 128) return null;

  const candidates = Array.from(
    new Set(params.identifiers.map((v) => normalizeOtpIdentifier(v)).filter(Boolean))
  );
  if (candidates.length === 0) return null;

  const now = new Date();
  const otp = await prisma.otpCode.findFirst({
    where: {
      tokenHash: hashOtpVerificationToken(token),
      consumedAt: null,
      tokenExpiresAt: { gte: now },
    },
    select: { id: true, identifier: true },
  });
  if (!otp) return null;

  const verifiedIdentifier = normalizeOtpIdentifier(otp.identifier);
  if (!verifiedIdentifier || !candidates.includes(verifiedIdentifier)) return null;

  return {
    id: otp.id,
    identifier: verifiedIdentifier,
    channel: otpChannelFor(verifiedIdentifier),
  };
}

/**
 * استهلاك ذرّي للتوكن: أول طلب فقط يفوز (updateMany بشرط consumedAt = null)،
 * فلا ينجح طلبان متزامنان بنفس التوكن ولا يُعاد استخدامه.
 */
export async function consumeOtpVerification(id: string): Promise<boolean> {
  const consumed = await prisma.otpCode.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return consumed.count === 1;
}

/** يستهلك توكن إثبات الملكية مرة واحدة (resolve + consume) ويعيد نتيجة التحقق أو null. */
export async function consumeOtpVerificationToken(params: {
  token: unknown;
  identifiers: unknown[];
}): Promise<OtpVerificationResult | null> {
  const resolved = await resolveOtpVerification(params);
  if (!resolved) return null;
  const consumed = await consumeOtpVerification(resolved.id);
  if (!consumed) return null;
  return { identifier: resolved.identifier, channel: resolved.channel };
}
