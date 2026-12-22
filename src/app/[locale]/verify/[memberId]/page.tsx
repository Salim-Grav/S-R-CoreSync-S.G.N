import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { toPublicCardVerification, formatWesternDate } from "@/lib/membership-cards";
import { Link } from "@/i18n/routing";
import { CheckCircle2, XCircle, AlertTriangle, ShieldCheck, ArrowRight, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PublicMemberVerifyPage({
  params,
}: {
  params: Promise<{ locale: string; memberId: string }>;
}) {
  const { locale, memberId } = await params;
  const t = await getTranslations({ locale, namespace: "verifyCard" });
  const isRtl = locale === "ar";
  const decoded = decodeURIComponent(memberId).trim();

  const card = await prisma.membershipCard.findFirst({
    where: {
      OR: [
        { memberId: decoded },
        { cardNumber: decoded.toUpperCase() },
        { qrToken: decoded },
      ],
    },
    include: {
      member: {
        select: { nameAr: true, nameNl: true, status: true },
      },
    },
  });

  const verification = card ? toPublicCardVerification(card) : null;

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-emerald-700"
        >
          {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{t("backHome")}</span>
        </Link>

        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-5">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>{t("partnerBadge")}</span>
          </div>

          {!verification ? (
            <div className="text-center py-6 space-y-2">
              <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <h1 className="text-lg font-black text-slate-900 dark:text-white">
                {t("statusNotFound")}
              </h1>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black ${
                  verification.valid
                    ? "bg-emerald-100 text-emerald-800"
                    : verification.status === "suspended"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                }`}
              >
                {verification.valid ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : verification.status === "suspended" ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                <span>
                  {verification.valid
                    ? t("statusActive")
                    : verification.status === "suspended"
                      ? t("statusSuspended")
                      : t("statusExpired")}
                </span>
              </div>

              <div>
                <p className="text-xs text-slate-400 font-bold">{t("memberNameLabel")}</p>
                <h1 className="text-2xl font-black text-slate-900 dark:text-white">
                  {isRtl ? verification.memberName : verification.memberNameNl || verification.memberName}
                </h1>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 block font-bold">{t("cardNumberLabel")}</span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400" dir="ltr">
                    {verification.cardNumber}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 block font-bold">{t("expiryDateLabel")}</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white" dir="ltr">
                    {formatWesternDate(verification.expiryDate)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          Platform engineered by{" "}
          <a
            href="https://sr-coresync.com/?utm_source=sgn_platform&utm_medium=verify"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors font-medium"
          >
            S&amp;R CoreSync
          </a>
        </p>
      </div>
    </div>
  );
}
