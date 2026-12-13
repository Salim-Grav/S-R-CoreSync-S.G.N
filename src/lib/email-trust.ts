/**
 * مدى الثقة بأن البريد القادم من مزوّد الدخول **موثّق فعلاً**.
 *
 * 🚨 لماذا؟ كان الربط التلقائي لعضو مجلس الإدارة (`autoLinkByEmail`) يمنح الدور
 * (حتى `admin`) لأي جلسة بريدها يطابق بريد العضو — بلا سؤال: هل المزوّد أثبت
 * أن صاحب هذا البريد يملكه؟ أي حساب Credentials مسجَّل ببريد عضو (بلا توثيق
 * بريد في نظامنا) كان يستولي على دور العضو.
 *
 * القاعدة الآن:
 *   - مزوّد يصرّح بالتوثيق (Google `email_verified` / Apple) ⇒ verified.
 *   - مزوّد لا يُرجع إلا بريداً موثّقاً بتصميمه (Facebook / Azure AD) ⇒ verified.
 *   - Credentials أو أي مزوّد آخر أو تصريح `false` ⇒ غير موثّق ⇒ **لا ربط تلقائي**.
 *
 * مخرج طوارئ موثّق: `AUTOLINK_ALLOW_UNVERIFIED=1` يعيد السلوك القديم
 * (يُستخدم فقط إذا تعطّل دخول عضو إدارة بسبب مزوّد لا يرسل حالة التوثيق).
 */

export type EmailTrust = "verified" | "unverified" | "unknown";

/** مزوّدات لا تُرجع إلا بريداً موثّقاً لدى المزوّد نفسه (بلا علم صريح). */
const TRUSTED_BY_DESIGN = new Set(["facebook", "azure-ad"]);

function asBool(value: unknown): boolean | null {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

export function sourceEmailTrust(input: { provider?: string | null; profile?: any }): EmailTrust {
  const provider = (input.provider || "").toLowerCase();
  const profile = input.profile || {};

  if (provider === "google" || provider === "apple") {
    const flag = asBool(profile.email_verified);
    if (flag === true) return "verified";
    if (flag === false) return "unverified";
    // العلم غائب: لا نفترض التوثيق — الغياب ليس إثباتاً.
    return "unknown";
  }

  if (TRUSTED_BY_DESIGN.has(provider)) {
    // إن صرّح المزوّد بعدم التوثيق (نادر) نصدّقه ونرفض.
    const explicitFalse = asBool(profile.email_verified ?? profile.verified_email);
    return explicitFalse === false ? "unverified" : "verified";
  }

  // credentials وأي مزوّد غير معروف: البريد لم يُثبَت ملكيته.
  return "unknown";
}

/** هل يُسمح بالربط التلقائي لهذه الجلسة؟ */
export function shouldAutoLink(input: { trust: EmailTrust; allowUnverified?: boolean }): boolean {
  if (input.allowUnverified) return true;
  return input.trust === "verified";
}

/** يقرأ مخرج الطوارئ من البيئة — الافتراضي: مغلق (آمن). */
export function allowUnverifiedAutoLink(env: Record<string, string | undefined> = process.env): boolean {
  const raw = (env.AUTOLINK_ALLOW_UNVERIFIED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}
