"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface VerificationResult {
  found: boolean;
  valid: boolean;
  status: "active" | "suspended" | "expired" | "not_found" | "partner_required";
  cardNumber?: string;
  memberName?: string;
  memberNameNl?: string;
  membershipType?: string;
  issueDate?: string;
  expiryDate?: string;
  error?: string;
}

/**
 * التحقق الداخلي من بطاقات العضوية — داخل لوحة التحكم فقط.
 *
 * خدمة البطاقات متوقفة مؤقتاً في الواجهة العامة (/membership-card و/verify-card)،
 * لذلك يستخدم الطاقم (admin/editor) هذا القسم للتحقق من أرقام البطاقات ورموز QR
 * قبل الإطلاق الرسمي. المسار /api/membership-cards/verify يتجاوز مفتاح الخدمة
 * لجلسات الطاقم فقط (انظر src/lib/staff-session.ts).
 */
export function InternalCardVerify() {
  const t = useTranslations("membershipCardsAdmin");
  const tv = useTranslations("verifyCard");

  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [error, setError] = useState("");

  const handleVerify = useCallback(
    async (event?: React.FormEvent) => {
      event?.preventDefault();
      const value = code.trim();
      if (!value || loading) return;
      setLoading(true);
      setError("");
      setResult(null);
      try {
        const res = await fetch(
          `/api/membership-cards/verify?code=${encodeURIComponent(value)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (res.ok && data?.found) {
          setResult(data as VerificationResult);
        } else if (res.status === 404) {
          setResult({ found: false, valid: false, status: "not_found" });
        } else {
          setError(typeof data?.error === "string" && data.error ? data.error : t("actionFailed"));
        }
      } catch {
        setError(t("actionFailed"));
      } finally {
        setLoading(false);
      }
    },
    [code, loading, t]
  );

  const statusLabel = result
    ? result.status === "active"
      ? tv("statusActive")
      : result.status === "suspended"
        ? tv("statusSuspended")
        : result.status === "expired"
          ? tv("statusExpired")
          : tv("statusNotFound")
    : "";

  const tone = !result
    ? ""
    : result.valid
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : result.found
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#1a5632]/10 text-[#1a5632] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900">{t("internalVerifyTitle")}</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
            {t("internalVerifySubtitle")}
          </p>
        </div>
      </div>

      <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={tv("inputPlaceholder")}
            dir="ltr"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1a5632]/25 focus:border-[#1a5632]"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>{loading ? tv("checkingBtn") : tv("verifyBtn")}</span>
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-rose-800">
          {error}
        </div>
      )}

      {result && (
        <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${tone}`}>
          <div className="flex items-center gap-2 font-black text-sm sm:text-base">
            {result.valid ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : result.found ? (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{statusLabel}</span>
          </div>

          {result.found ? (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("cardNumberLabel")}</dt>
                  <dd className="font-mono font-bold mt-0.5" dir="ltr">
                    {result.cardNumber || "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("memberNameLabel")}</dt>
                  <dd className="font-bold mt-0.5">{result.memberName || result.memberNameNl || "—"}</dd>
                </div>
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("membershipTypeLabel")}</dt>
                  <dd className="font-bold mt-0.5">{result.membershipType || "—"}</dd>
                </div>
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("issueDateLabel")}</dt>
                  <dd className="font-bold mt-0.5" dir="ltr">
                    {result.issueDate || "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("expiryDateLabel")}</dt>
                  <dd className="font-bold mt-0.5" dir="ltr">
                    {result.expiryDate || "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-white/70 border border-black/5 px-3 py-2">
                  <dt className="text-[11px] font-bold opacity-60">{tv("statusLabel")}</dt>
                  <dd className="font-bold mt-0.5">{statusLabel}</dd>
                </div>
              </dl>
              <p className="text-xs sm:text-sm font-bold opacity-80">
                {result.valid ? tv("discountEligible") : tv("notEligible")}
              </p>
            </>
          ) : (
            <p className="text-xs sm:text-sm font-bold opacity-80">{tv("notFoundMessage")}</p>
          )}
        </div>
      )}
    </section>
  );
}
