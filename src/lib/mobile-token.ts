import { createHmac, timingSafeEqual } from "crypto";

/**
 * 🔐 توقيع توكن تطبيق الموبايل مع تاريخ انتهاء صلاحية.
 *
 * الصيغة:  v1.<userId>.<expUnixSec>.<sig>
 *          حيث sig = base64url(HMAC-SHA256("v1.<userId>.<expUnixSec>"))
 *
 * السر: `MOBILE_TOKEN_SECRET` (مفضّل)، وإلا `NEXTAUTH_SECRET`، وإلا `SGN_ADMIN_SECRET`.
 */

const VERSION = "v1";
const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function getSecret(): string {
  return (
    process.env.MOBILE_TOKEN_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.SGN_ADMIN_SECRET?.trim() ||
    ""
  );
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signMobileToken(userId: string, ttlSeconds = DEFAULT_TTL_SECONDS): string {
  const secret = getSecret();
  if (!secret) {
    // لا نُصدر توكن غير موقَّع أبداً — الخطأ يظهر بالسجل بدل الفشل الصامت.
    throw new Error("MOBILE_TOKEN_SECRET (or NEXTAUTH_SECRET / SGN_ADMIN_SECRET) is not configured");
  }
  const exp = Math.floor(Date.now() / 1000) + Math.floor(ttlSeconds);
  const payload = `${VERSION}.${userId}.${exp}`;
  return `${payload}.${signPayload(payload, secret)}`;
}

/** يعيد `userId` إذا كان التوكن صالحاً وغير منتهي الصلاحية، وإلا `null`. */
export function verifyMobileToken(token: string): string | null {
  const secret = getSecret();
  if (!secret || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 4) return null;

  const [version, userId, expStr, sig] = parts;
  if (version !== VERSION || !userId || !expStr || !sig) return null;

  const exp = Number(expStr);
  if (!Number.isInteger(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  const expected = signPayload(`${version}.${userId}.${expStr}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;

  return userId;
}

const PDF_DOWNLOAD_VERSION = "v1dl";

/**
 * توكن مؤقت ومقصور على تنزيل ملف PDF لعضو محدّد (٦٠ ثانية افتراضياً)
 * لتفادي وضع توكن المصادقة الدائم في رابط المتصفح.
 */
export function signPdfDownloadToken(userId: string, memberId: string, ttlSeconds = 60): string {
  const secret = getSecret();
  if (!secret) {
    throw new Error("MOBILE_TOKEN_SECRET (or NEXTAUTH_SECRET / SGN_ADMIN_SECRET) is not configured");
  }
  const exp = Math.floor(Date.now() / 1000) + Math.floor(ttlSeconds);
  const payload = `${PDF_DOWNLOAD_VERSION}.${userId}.${memberId}.${exp}`;
  return `${payload}.${signPayload(payload, secret)}`;
}

export function verifyPdfDownloadToken(token: string, expectedMemberId: string): string | null {
  const secret = getSecret();
  if (!secret || !token || !expectedMemberId) return null;

  const parts = token.split(".");
  if (parts.length !== 5) return null;

  const [version, userId, memberId, expStr, sig] = parts;
  if (version !== PDF_DOWNLOAD_VERSION || !userId || memberId !== expectedMemberId || !expStr || !sig) {
    return null;
  }

  const exp = Number(expStr);
  if (!Number.isInteger(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  const expected = signPayload(`${version}.${userId}.${memberId}.${expStr}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;

  return userId;
}
