"use client";

import { useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { LayoutTemplate, Users2, FileCheck2, ArrowLeft, ArrowRight } from "lucide-react";

const TEMPLATES = {
  ar: {
    badge: "قوالب مؤسسية موحّدة",
    title: "معرض القوالب المؤسسية الجاهزة",
    subtitle: "نماذج موحّدة بنفس الهوية (الأخضر الزمردي والذهبي) للاستخدام عبر منصات الجالية والمنظمات.",
    open: "معاينة القسم",
    items: [
      {
        tag: "قالب 01 — رئيسية",
        title: "واجهة المنظمة التعريفية",
        desc: "عرض الرسالة، الرؤية، عدّادات الأثر، والفعاليات القادمة بتصميم هادئ وموثوق.",
        href: "/about",
        icon: LayoutTemplate,
      },
      {
        tag: "قالب 02 — بوابة",
        title: "العضوية والمتطوعين",
        desc: "نماذج تسجيل الأعضاء، توزيع اللجان، ومتابعة المهام وساعات التطوع.",
        href: "/join",
        icon: Users2,
      },
      {
        tag: "قالب 03 — حوكمة",
        title: "التقارير والشفافية",
        desc: "صفحة أرشفة التقارير السنوية والمالية واللوائح الداخلية بطريقة واضحة للممولين والأعضاء.",
        href: "/regulations",
        icon: FileCheck2,
      },
    ],
  },
  en: {
    badge: "Unified Institutional Templates",
    title: "Institutional Templates Showcase",
    subtitle: "Standardized layouts sharing the emerald & gold identity for community and partner organizations.",
    open: "Preview section",
    items: [
      {
        tag: "Template 01 — Overview",
        title: "Organization Landing",
        desc: "Mission, vision, impact counters, and upcoming events in a calm, trustworthy layout.",
        href: "/about",
        icon: LayoutTemplate,
      },
      {
        tag: "Template 02 — Portal",
        title: "Membership & Volunteers",
        desc: "Member registration, committee assignments, and volunteer tracking.",
        href: "/join",
        icon: Users2,
      },
      {
        tag: "Template 03 — Governance",
        title: "Reports & Transparency",
        desc: "Archive annual reports, finances, and internal bylaws clearly for members and donors.",
        href: "/regulations",
        icon: FileCheck2,
      },
    ],
  },
  nl: {
    badge: "Uniforme Sjabloonbibliotheek",
    title: "Overzicht van Institutionele Sjablonen",
    subtitle: "Standaardindelingen in dezelfde smaragdgroene en gouden huisstijl voor organisaties.",
    open: "Bekijk sectie",
    items: [
      {
        tag: "Sjabloon 01 — Overzicht",
        title: "Organisatiepagina",
        desc: "Missie, visie, impactcijfers en komende evenementen in een rustige, betrouwbare opzet.",
        href: "/about",
        icon: LayoutTemplate,
      },
      {
        tag: "Sjabloon 02 — Portaal",
        title: "Lidmaatschap & Vrijwilligers",
        desc: "Registratie, commissiebeheer en het bijhouden van vrijwilligersuren.",
        href: "/join",
        icon: Users2,
      },
      {
        tag: "Sjabloon 03 — Governance",
        title: "Rapporten & Transparantie",
        desc: "Jaarverslagen, financiën en statuten overzichtelijk voor leden en donateurs.",
        href: "/regulations",
        icon: FileCheck2,
      },
    ],
  },
};

export function TemplatesShowcase() {
  const locale = (useLocale() as "ar" | "en" | "nl") || "ar";
  const isRtl = locale === "ar";
  const content = TEMPLATES[locale] || TEMPLATES.ar;

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 py-10"
    >
      <div className="mb-7 max-w-2xl">
        <span className="inline-flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#f3e4b2] border border-[#c8a84e]/35 mb-3">
          {content.badge}
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-[#1a5632] dark:text-white tracking-tight">
          {content.title}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          {content.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {content.items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.tag}
              href={item.href}
              onMouseMove={handleMouseMove}
              className="group relative overflow-hidden rounded-3xl border border-[#1a5632]/15 dark:border-[#c8a84e]/25 bg-white dark:bg-slate-900/60 p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-[#c8a84e]/60 transition-all duration-300"
            >
              {/* Spotlight mouse hover glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background:
                    "radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgba(200, 168, 78, 0.16), transparent 70%)",
                }}
              />

              <div className="relative z-10">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[#c8a84e]/15 text-[#8a6d1f] dark:text-[#f3e4b2]">
                    {item.tag}
                  </span>
                  <span className="w-10 h-10 rounded-xl bg-[#1a5632]/10 dark:bg-[#c8a84e]/15 text-[#1a5632] dark:text-[#c8a84e] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                </div>

                <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                  {item.desc}
                </p>

                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1a5632] dark:text-[#c8a84e]">
                  <span>{content.open}</span>
                  {isRtl ? (
                    <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  )}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
