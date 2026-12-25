"use client";

import { useTranslations } from "next-intl";
import { ExternalLink, ShieldCheck } from "lucide-react";

interface PartnerNewsNoticeProps {
  source?: string | null;
  sourceUrl?: string | null;
}

export function PartnerNewsNotice({ source, sourceUrl }: PartnerNewsNoticeProps) {
  const t = useTranslations("partnerNews");
  if (!source) return null;

  const isExternal =
    !/^(community|sgn|internal|local)$/i.test(source.trim()) &&
    source.trim().length > 0;

  if (!isExternal) return null;

  return (
    <div className="mb-6 rounded-2xl border border-[#c8a84e]/35 bg-[#c8a84e]/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#8a6d1f] dark:text-[#f3e4b2]">
          <ShieldCheck className="w-4 h-4 text-[#c8a84e]" />
          {t("badge", { source })}
        </span>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {t("excerptNotice")}
        </p>
      </div>
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 shrink-0 px-4 py-2 rounded-xl bg-[#1a5632] hover:bg-[#144427] text-white text-xs font-bold transition-colors"
        >
          <span>{t("readOriginal")}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </div>
  );
}
