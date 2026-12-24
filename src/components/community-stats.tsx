"use client";
import { useEffect, useState } from "react";
import { Newspaper, Users, Calendar, Eye, TrendingUp } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { formatLocalizedNumber } from "@/lib/language-guard";
import { toStandardNumbers } from "@/lib/date";

interface StatsData {
  posts?: number;
  users?: number;
  events?: number;
  totalViews?: number;
}

const defaultStats: StatsData = {
  posts: 0,
  users: 0,
  events: 0,
  totalViews: 0,
};

// Component for animating numbers counting up smoothly
function AnimatedNumber({ value, locale }: { value: number; locale: string }) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    if (start === end) {
      setDisplayValue(end);
      return;
    }

    const duration = 1500; // Animation duration in milliseconds
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function (easeOutQuad)
      const easeProgress = progress * (2 - progress);
      const current = Math.floor(easeProgress * (end - start) + start);
      
      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setDisplayValue(end);
      }
    };

    requestAnimationFrame(animate);
  }, [value]);

  return (
    <span style={{ fontFamily: locale === "ar" ? "var(--font-almarai), sans-serif" : "system-ui, -apple-system, sans-serif" }}>
      {toStandardNumbers(formatLocalizedNumber(displayValue, locale))}
    </span>
  );
}

export function CommunityStats() {
  const t = useTranslations('communityStats');
  const locale = useLocale();
  const [stats, setStats] = useState<StatsData>(defaultStats);

  const cards = [
    { key: "posts" as const, icon: Newspaper, label: t('articles'), gradient: "from-[#1a5632] to-emerald-700", lineColor: "bg-[#1a5632] dark:bg-[#c8a84e]" },
    { key: "users" as const, icon: Users, label: t('members'), gradient: "from-[#c8a84e] to-amber-600", lineColor: "bg-[#c8a84e]" },
    { key: "events" as const, icon: Calendar, label: t('events'), gradient: "from-emerald-700 to-[#1a5632]", lineColor: "bg-[#1a5632] dark:bg-emerald-500" },
    { key: "totalViews" as const, icon: Eye, label: t('views'), gradient: "from-amber-600 to-[#c8a84e]", lineColor: "bg-[#c8a84e]" },
  ];

  useEffect(() => {
    fetch("/api/stats")
      .then(r => r.json())
      .then(data => {
        if (data && typeof data === "object") setStats(data);
      })
      .catch(() => {});
  }, []);

  return (
    <section className="relative overflow-hidden w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-12 md:py-16 my-8 rounded-3xl border border-[#1a5632]/15 dark:border-[#c8a84e]/20 bg-white/70 dark:bg-slate-950/60 backdrop-blur-md shadow-sm">
      {/* Decorative ambient background glows */}
      <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-[#c8a84e]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 translate-x-1/2 translate-y-1/2 w-80 h-80 bg-[#1a5632]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative flex flex-col items-center text-center mb-12">
        {/* Clean bold heading without underline */}
        <h2 className="text-3xl md:text-5xl font-black text-[#1a5632] dark:text-white tracking-tight mb-6">
          {t('title')}
        </h2>

        {/* Badge: styled with pulsing gold dot to show live status */}
        <div className="inline-flex items-center gap-2 bg-[#c8a84e]/12 dark:bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#f3e4b2] text-xs font-semibold px-4 py-1.5 rounded-full border border-[#c8a84e]/35 shadow-sm">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#c8a84e] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#c8a84e]"></span>
          </span>
          <TrendingUp className="w-3.5 h-3.5" />
          {t('badge')}
        </div>
      </div>

      <div className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
        {cards.map(card => {
          const Icon = card.icon;
          const value = stats[card.key] ?? 0;
          return (
            <div 
              key={card.key} 
              className="group relative bg-white dark:bg-slate-900/50 rounded-2xl p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 border border-[#1a5632]/10 dark:border-[#c8a84e]/20 hover:border-[#c8a84e]/55 overflow-hidden"
            >
              {/* Subtle gradient glow on card hover */}
              <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-0 group-hover:opacity-[0.03] transition-opacity duration-300 pointer-events-none`} />
              
              <div className="flex items-center justify-between mb-4">
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.gradient} flex items-center justify-center shadow-md group-hover:scale-110 transition-transform duration-300`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
                {/* Visual dot matching card category color */}
                <div className={`h-2 w-2 rounded-full ${card.lineColor} opacity-30 group-hover:opacity-100 transition-opacity`} />
              </div>
              
              <p className="text-3.5xl md:text-4.5xl font-extrabold text-gray-900 dark:text-white tracking-tight mb-1">
                <AnimatedNumber value={value} locale={locale} />
              </p>
              <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">{card.label}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
