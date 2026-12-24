"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { CalendarDays, MapPin, ArrowLeft, Landmark, Briefcase } from "lucide-react";
import { formatDate, toStandardNumbers } from "@/lib/date";

interface EventItem {
  id: string;
  title: string;
  description: string | null;
  date: string;
  location: string | null;
  image: string | null;
  category: string;
}

interface BoardMember {
  id: string;
  name: string;
  role: string;
  roleAr?: string | null;
  photo?: string | null;
  isFounder?: boolean;
}

/**
 * قسم مزدوج: الفعاليات القادمة (المدينة + التاريخ) بجانب نظرة على المكاتب التنفيذية.
 */
export function EventsAndOffices() {
  const t = useTranslations("home");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [events, setEvents] = useState<EventItem[]>([]);
  const [offices, setOffices] = useState<BoardMember[]>([]);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/events?upcoming=true&limit=4", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const list: EventItem[] = Array.isArray(data) ? data : Array.isArray(data?.events) ? data.events : [];
        if (active) setEvents(list.slice(0, 4));
      } catch {
        // تجاهل — القسم يظهر فقط إن توفرت البيانات
      }

      try {
        const res = await fetch("/api/board", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const list: BoardMember[] = Array.isArray(data) ? data : Array.isArray(data?.members) ? data.members : [];
        const execs = list.filter((m) => !m.isFounder).slice(0, 6);
        if (active) setOffices(execs.length ? execs : list.slice(0, 6));
      } catch {
        // تجاهل
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  if (!events.length && !offices.length) return null;

  return (
    <section className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-10" dir={isRtl ? "rtl" : "ltr"}>
      <div className="grid lg:grid-cols-2 gap-6">
        {/* الفعاليات القادمة */}
        <div className="bg-white dark:bg-slate-900 border border-[#1a5632]/15 dark:border-[#c8a84e]/20 hover:border-[#c8a84e]/45 transition-all duration-300 rounded-3xl p-6 shadow-sm hover:shadow-lg">
          <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-[#1a5632]/10 dark:border-[#c8a84e]/15">
            <h2 className="text-lg font-black text-[#1a5632] dark:text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#c8a84e]" />
              <span>{t("eventsSection.title")}</span>
            </h2>
            <Link href="/events" className="text-xs font-bold text-[#1a5632] dark:text-[#c8a84e] hover:underline inline-flex items-center gap-1">
              <span>{t("viewAll")}</span>
              {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5 rotate-180" />}
            </Link>
          </div>

          {events.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">{t("eventsSection.empty")}</p>
          ) : (
            <div className="space-y-3">
              {events.map((event) => (
                <article
                  key={event.id}
                  className="flex items-start gap-3 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="shrink-0 w-14 h-14 rounded-xl bg-[#1a5632]/10 dark:bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#c8a84e] flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold uppercase leading-none">{toStandardNumbers(formatDate(event.date, locale)).split(" ").slice(0, 1)}</span>
                    <span className="text-lg font-black leading-none mt-0.5">{toStandardNumbers(formatDate(event.date, locale)).split(" ").slice(1, 2)}</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {toStandardNumbers(event.title)}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3 h-3" />
                        {toStandardNumbers(formatDate(event.date, locale))}
                      </span>
                      {event.location && (
                        <span className="inline-flex items-center gap-1 font-bold">
                          <MapPin className="w-3 h-3" />
                          {toStandardNumbers(event.location)}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* المكاتب التنفيذية */}
        <div className="bg-gradient-to-br from-[#1a5632] to-[#0f3d23] text-white rounded-3xl p-6 shadow-lg">
          <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-white/15">
            <h2 className="text-lg font-black flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#c8a84e]" />
              <span>{t("officesSection.title")}</span>
            </h2>
            <Link href="/about" className="text-xs font-bold text-[#c8a84e] hover:underline inline-flex items-center gap-1">
              <span>{t("officesSection.more")}</span>
              {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5 rotate-180" />}
            </Link>
          </div>

          {offices.length === 0 ? (
            <p className="text-sm text-white/70 py-6 text-center">{t("officesSection.empty")}</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {offices.map((office) => (
                <div key={office.id} className="flex items-center gap-3 bg-white/10 border border-white/10 rounded-xl p-3">
                  <span className="w-10 h-10 rounded-xl bg-[#c8a84e]/20 text-[#c8a84e] flex items-center justify-center shrink-0">
                    <Briefcase className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{toStandardNumbers(office.name)}</p>
                    <p className="text-[11px] text-white/70 truncate">
                      {toStandardNumbers(office.roleAr || office.role || "")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="mt-5 pt-4 border-t border-white/15 text-xs text-white/70 leading-relaxed">
            {t("officesSection.description")}
          </p>
        </div>
      </div>
    </section>
  );
}
