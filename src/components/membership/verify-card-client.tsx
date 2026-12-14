"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import {
  QrCode,
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Camera,
  CameraOff,
  Sparkles,
  CreditCard,
  Lock,
  LogOut,
  KeyRound,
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

type UnlockErrorKey = "invalidPartnerCode" | "partnerNotConfigured" | "partnerUnlockFailed";

export function VerifyCardClient() {
  const t = useTranslations("verifyCard");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const searchParams = useSearchParams();

  const [inputCode, setInputCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  // بوابة الشركاء: التحقق يتطلب جلسة شريك موقعة (كوكي) أو جلسة طاقم مسجلة الدخول
  const [partnerRequired, setPartnerRequired] = useState(false);
  const [partnerMode, setPartnerMode] = useState(false);
  const [partnerCode, setPartnerCode] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<UnlockErrorKey | "">("");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingCodeRef = useRef<string>("");

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const runVerify = useCallback(async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setLoading(true);
    setCameraError("");
    try {
      const res = await fetch(
        `/api/membership-cards/verify?code=${encodeURIComponent(code)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (
        res.status === 403 &&
        (data?.code === "PARTNER_REQUIRED" || data?.status === "partner_required")
      ) {
        pendingCodeRef.current = code;
        setPartnerRequired(true);
        setResult(null);
        return;
      }
      const authMode = res.headers.get("x-verify-auth");
      if (authMode === "partner") setPartnerMode(true);
      if (authMode === "staff") setPartnerMode(false);
      if (res.ok && data?.found) {
        setPartnerRequired(false);
        setResult(data as VerificationResult);
      } else {
        setPartnerRequired(false);
        setResult({
          found: false,
          valid: false,
          status: "not_found",
          error: data?.error,
        });
      }
    } catch {
      setResult({
        found: false,
        valid: false,
        status: "not_found",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleVerify = useCallback(
    async (explicitCode?: string) => {
      await runVerify(explicitCode ?? inputCode);
    },
    [inputCode, runVerify]
  );

  const handleUnlock = useCallback(async () => {
    const code = partnerCode.trim();
    if (!code) return;
    setUnlocking(true);
    setUnlockError("");
    try {
      const res = await fetch("/api/membership-cards/partner-access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setUnlockError(
          data?.code === "PARTNER_ACCESS_NOT_CONFIGURED"
            ? "partnerNotConfigured"
            : data?.code === "INVALID_PARTNER_CODE"
              ? "invalidPartnerCode"
              : "partnerUnlockFailed"
        );
        return;
      }
      setPartnerCode("");
      setPartnerMode(true);
      setPartnerRequired(false);
      const retryCode = pendingCodeRef.current || inputCode;
      if (retryCode.trim()) {
        await runVerify(retryCode);
      }
    } catch {
      setUnlockError("partnerUnlockFailed");
    } finally {
      setUnlocking(false);
    }
  }, [partnerCode, inputCode, runVerify]);

  const handleEndPartnerSession = useCallback(async () => {
    try {
      await fetch("/api/membership-cards/partner-access", { method: "DELETE" });
    } catch {
      // تجاهل أخطاء الشبكة — تنتهي الجلسة تلقائياً بعد 12 ساعة على أي حال
    }
    pendingCodeRef.current = "";
    setPartnerMode(false);
    setPartnerRequired(false);
    setResult(null);
  }, []);

  // Auto-verify if QR URL includes ?code= / ?token= / ?id= (runs only when the URL parameter changes)
  useEffect(() => {
    const paramCode =
      searchParams.get("code") || searchParams.get("token") || searchParams.get("id");
    if (paramCode) {
      setInputCode(paramCode);
      void runVerify(paramCode);
    }
  }, [searchParams, runVerify]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startQrScanner = async () => {
    setCameraError("");
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
    if (!BarcodeDetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(t("cameraUnsupported"));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);

      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });

      const scanFrame = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const barcodes = await detector.detect(videoRef.current);
            if (Array.isArray(barcodes) && barcodes.length > 0 && barcodes[0]?.rawValue) {
              const scanned = String(barcodes[0].rawValue).trim();
              setInputCode(scanned);
              stopCamera();
              void runVerify(scanned);
              return;
            }
          }
        } catch {
          // Ignore single frame errors
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setCameraError(t("cameraUnsupported"));
    }
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{t("backHome")}</span>
          </Link>
        </div>

        {/* Hero Header */}
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-4 py-1.5 rounded-full border border-emerald-500/20">
            <ShieldCheck className="w-4 h-4" />
            <span>{t("partnerBadge")}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {t("title")}
          </h1>

          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
            {t("subtitle")}
          </p>
        </div>

        {partnerMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {t("partnerSessionActive")}
            </span>
            <button
              type="button"
              onClick={() => void handleEndPartnerSession()}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-white/70 dark:bg-slate-900/60 px-3 py-1 text-[11px] font-black text-emerald-800 dark:text-emerald-300 hover:bg-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t("endPartnerSession")}
            </button>
          </div>
        )}

        {/* Partner Access Panel — يظهر عندما يتطلب الخادم جلسة شريك */}
        {partnerRequired ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {t("partnerOnlyTitle")}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t("partnerOnlyDesc")}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleUnlock();
              }}
              className="space-y-3"
            >
              <label
                htmlFor="partner-access-code"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400"
              >
                {t("partnerCodeLabel")}
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <KeyRound
                    className={`w-4 h-4 text-slate-400 absolute top-3.5 ${
                      isRtl ? "right-3.5" : "left-3.5"
                    }`}
                  />
                  <input
                    id="partner-access-code"
                    type="password"
                    dir="ltr"
                    autoComplete="off"
                    value={partnerCode}
                    onChange={(e) => setPartnerCode(e.target.value)}
                    placeholder={t("partnerCodePlaceholder")}
                    className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl py-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold ${
                      isRtl ? "pr-10 pl-3 text-right" : "pl-10 pr-3"
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={unlocking || !partnerCode.trim()}
                  className="px-6 py-3 bg-[#1a5632] hover:bg-[#0f3d23] text-white font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {unlocking ? t("unlockingBtn") : t("unlockBtn")}
                </button>
              </div>
              {unlockError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{t(unlockError)}</span>
                </div>
              )}
            </form>
          </div>
        ) : (
          <>
        {/* Input & QR Scanner Panel */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 text-slate-400 absolute top-3.5 ${
                  isRtl ? "right-3.5" : "left-3.5"
                }`}
              />
              <input
                type="text"
                dir="ltr"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleVerify()}
                placeholder={t("inputPlaceholder")}
                className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl py-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold ${
                  isRtl ? "pr-10 pl-3 text-right" : "pl-10 pr-3"
                }`}
              />
            </div>

            <button
              type="button"
              onClick={() => handleVerify()}
              disabled={loading || !inputCode.trim()}
              className="px-6 py-3 bg-[#1a5632] hover:bg-[#0f3d23] text-white font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all disabled:opacity-50 cursor-pointer shrink-0"
            >
              {loading ? t("checkingBtn") : t("verifyBtn")}
            </button>

            <button
              type="button"
              onClick={cameraActive ? stopCamera : startQrScanner}
              className={`px-4 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 border transition-colors cursor-pointer shrink-0 ${
                cameraActive
                  ? "bg-rose-600 text-white border-rose-600 hover:bg-rose-700"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              <span>{cameraActive ? t("stopCameraBtn") : t("scanQrBtn")}</span>
            </button>
          </div>

          {cameraActive && (
            <div className="rounded-2xl overflow-hidden border border-emerald-500/40 bg-black relative">
              <video ref={videoRef} className="w-full max-h-72 object-cover" playsInline muted />
              <div className="p-2.5 bg-slate-900/90 text-center text-xs text-emerald-300 font-medium flex items-center justify-center gap-2">
                <QrCode className="w-4 h-4" />
                <span>{t("cameraHint")}</span>
              </div>
            </div>
          )}

          {cameraError && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Safe Public Verification Result */}
          {result && result.found && (
            <div
              className={`rounded-3xl border-2 p-6 space-y-5 ${
                result.valid
                  ? "bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border-emerald-500/40"
                  : result.status === "suspended"
                    ? "bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent border-amber-500/40"
                    : "bg-gradient-to-br from-rose-500/10 via-rose-500/5 to-transparent border-rose-500/40"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${
                      result.valid
                        ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                        : result.status === "suspended"
                          ? "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300"
                          : "bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300"
                    }`}
                  >
                    {result.valid ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : result.status === "suspended" ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>
                      {result.valid
                        ? t("statusActive")
                        : result.status === "suspended"
                          ? t("statusSuspended")
                          : t("statusExpired")}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">
                      {t("memberNameLabel")}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {isRtl ? result.memberName : result.memberNameNl || result.memberName}
                    </h2>
                  </div>
                </div>

                <div className="text-end bg-white dark:bg-slate-800/90 rounded-2xl px-4 py-2.5 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    {t("cardNumberLabel")}
                  </span>
                  <span
                    className="text-base sm:text-lg font-mono font-black text-emerald-700 dark:text-emerald-400"
                    dir="ltr"
                  >
                    {result.cardNumber}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 block font-bold">
                    {t("membershipTypeLabel")}
                  </span>
                  <span className="font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5 mt-0.5">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                    {result.membershipType}
                  </span>
                </div>

                <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 block font-bold">
                    {t("issueDateLabel")}
                  </span>
                  <span className="font-mono font-black text-slate-900 dark:text-white mt-0.5 block" dir="ltr">
                    {result.issueDate}
                  </span>
                </div>

                <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 block font-bold">
                    {t("expiryDateLabel")}
                  </span>
                  <span className="font-mono font-black text-slate-900 dark:text-white mt-0.5 block" dir="ltr">
                    {result.expiryDate}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs font-bold">
                <Sparkles
                  className={`w-4 h-4 shrink-0 ${
                    result.valid ? "text-[#c8a84e]" : "text-slate-400"
                  }`}
                />
                <span
                  className={
                    result.valid
                      ? "text-emerald-800 dark:text-emerald-300"
                      : "text-rose-700 dark:text-rose-300"
                  }
                >
                  {result.valid ? t("discountEligible") : t("notEligible")}
                </span>
              </div>
            </div>
          )}

          {result && result.status !== "partner_required" && !result.found && (
            <div className="rounded-3xl bg-rose-50 dark:bg-rose-950/30 border-2 border-rose-200 dark:border-rose-800 p-6 text-center space-y-2">
              <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="font-black text-rose-800 dark:text-rose-200">{t("statusNotFound")}</h3>
              <p className="text-xs text-rose-700 dark:text-rose-300">{t("notFoundMessage")}</p>
            </div>
          )}
        </div>
          </>
        )}
      </div>
    </div>
  );
}
