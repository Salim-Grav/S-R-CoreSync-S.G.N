"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TopBar } from "@/components/home/top-bar";
import { SiteHeader } from "@/components/home/site-header";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";

const NL_PROVINCES = [
  "Zuid-Holland", "Noord-Holland", "Utrecht", "Gelderland", "Noord-Brabant",
  "Overijssel", "Flevoland", "Groningen", "Friesland", "Drenthe", "Zeeland", "Limburg",
];

export default function PartnerOrganizationRegisterPage() {
  const t = useTranslations("partnerOrgs");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [orgName, setOrgName] = useState("");
  const [kvkNumber, setKvkNumber] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("Zuid-Holland");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [cooperationPlan, setCooperationPlan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/partner-organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgName,
          kvkNumber,
          city,
          province,
          contactEmail,
          contactPhone,
          website,
          cooperationPlan,
        }),
      });
      if (res.ok) {
        setSuccess(true);
        setOrgName("");
        setKvkNumber("");
        setCity("");
        setContactEmail("");
        setContactPhone("");
        setWebsite("");
        setCooperationPlan("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <TopBar />
      <SiteHeader />
      <main className="max-w-2xl mx-auto px-4 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-[#1a5632] dark:text-emerald-400 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{t("title")}</h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{t("subtitle")}</p>
        </div>

        {success && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3 text-emerald-800 text-xs sm:text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t("successMsg")}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("orgName")}</label>
              <input type="text" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("kvkNumber")}</label>
              <input type="text" dir="ltr" required value={kvkNumber} onChange={(e) => setKvkNumber(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("city")}</label>
              <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("province")}</label>
              <select value={province} onChange={(e) => setProvince(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs">
                {NL_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("contactEmail")}</label>
              <input type="email" dir="ltr" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("contactPhone")}</label>
              <input type="text" dir="ltr" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("website")}</label>
            <input type="url" dir="ltr" value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("cooperationPlan")}</label>
            <textarea rows={4} required value={cooperationPlan} onChange={(e) => setCooperationPlan(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs" />
          </div>

          <button type="submit" disabled={submitting} className="w-full py-3 rounded-xl bg-[#1a5632] hover:bg-[#0f3d23] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t("submitBtn")}</span>
          </button>
        </form>
      </main>
    </div>
  );
}
