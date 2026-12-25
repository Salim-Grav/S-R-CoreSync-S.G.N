"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ShieldCheck, CheckCircle2 } from "lucide-react";

export default function NdaPage() {
  const t = useTranslations("ndaPage");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/nda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("error"));
      setSigned(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("error"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      dir={isRtl ? "rtl" : "ltr"}
      className="mx-auto max-w-3xl px-4 py-12 space-y-6"
    >
      <div className="rounded-3xl border border-[#c8a84e]/35 bg-white dark:bg-slate-900/70 p-6 sm:p-10 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#c8a84e]/15 text-[#c8a84e] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#1a5632] dark:text-white">
              {t("title")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {t("subtitle")}
            </p>
          </div>
        </div>

        <ul className="space-y-3 rounded-2xl bg-slate-50 dark:bg-black/25 border border-slate-200/70 dark:border-white/10 p-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed list-disc list-inside">
          <li>{t("clause1")}</li>
          <li>{t("clause2")}</li>
          <li>{t("clause3")}</li>
          <li>{t("clause4")}</li>
        </ul>

        {signed ? (
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 text-emerald-800 dark:text-emerald-300 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t("success")}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-slate-700 dark:text-slate-300">
                {t("fullName")}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-[#c8a84e]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-slate-700 dark:text-slate-300">
                {t("email")}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-[#c8a84e]"
              />
            </div>

            {error && (
              <p className="text-xs font-semibold text-red-500">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto rounded-xl bg-[#1a5632] hover:bg-[#144427] text-white font-bold text-sm px-6 py-3 transition-colors disabled:opacity-50"
            >
              {submitting ? t("signing") : t("signBtn")}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ShieldCheck, CheckCircle2 } from "lucide-react";

export default function NdaPage() {
  const t = useTranslations("ndaPage");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/nda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("error"));
      setSigned(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("error"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      dir={isRtl ? "rtl" : "ltr"}
      className="mx-auto max-w-3xl px-4 py-12 space-y-6"
    >
      <div className="rounded-3xl border border-[#c8a84e]/35 bg-white dark:bg-slate-900/70 p-6 sm:p-10 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#c8a84e]/15 text-[#c8a84e] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#1a5632] dark:text-white">
              {t("title")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {t("subtitle")}
            </p>
          </div>
        </div>

        <ul className="space-y-3 rounded-2xl bg-slate-50 dark:bg-black/25 border border-slate-200/70 dark:border-white/10 p-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed list-disc list-inside">
          <li>{t("clause1")}</li>
          <li>{t("clause2")}</li>
          <li>{t("clause3")}</li>
          <li>{t("clause4")}</li>
        </ul>

        {signed ? (
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 text-emerald-800 dark:text-emerald-300 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t("success")}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-slate-700 dark:text-slate-300">
                {t("fullName")}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-[#c8a84e]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-slate-700 dark:text-slate-300">
                {t("email")}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-[#c8a84e]"
              />
            </div>

            {error && (
              <p className="text-xs font-semibold text-red-500">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto rounded-xl bg-[#1a5632] hover:bg-[#144427] text-white font-bold text-sm px-6 py-3 transition-colors disabled:opacity-50"
            >
              {submitting ? t("signing") : t("signBtn")}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

