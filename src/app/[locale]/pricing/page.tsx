"use client";

import { Suspense, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { 
  Crown, Check, Sparkles, Building2, ShieldCheck, CreditCard, 
  ArrowRight, ArrowLeft, HeartHandshake, Zap, Bell, CheckCircle2, ChevronRight, Landmark
} from "lucide-react";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { PricingReasonBanner } from "@/components/pricing/pricing-reason-banner";

export default function PricingPage() {
  const locale = useLocale() as "ar" | "en" | "nl";
  const isAr = locale === "ar";
  const isNl = locale === "nl";
  const t = useTranslations("pricingCheckout");

  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState(false);

  /** بيانات التحويل البنكي التي يعيدها الخادم — لا نكتب أي حساب أو مرجع داخل الواجهة. */
  const [bankInfo, setBankInfo] = useState<null | {
    reference: string;
    amount: string;
    accountName: string;
    iban: string;
    bic: string;
    bankName: string;
  }>(null);

  const vipMonthly = "2.99";
  const vipYearly = "29.00";

  const planIdFor = (plan: string) =>
    plan === "vip" ? (billingCycle === "monthly" ? "vip_monthly" : "vip_yearly") : plan;

  const planNameFor = (plan: string) =>
    plan === "vip"
      ? billingCycle === "monthly"
        ? t("planVipMonthly")
        : t("planVipYearly")
      : plan === "silver"
      ? t("planSilver")
      : t("planGold");

  const planAmountFor = (plan: string) =>
    plan === "vip" ? (billingCycle === "monthly" ? vipMonthly : vipYearly) : plan === "silver" ? "15.00" : "49.00";

  /** يعرض المبلغ بصيغة القسم: أرقام مشرقية للعربي، لاتينية لغيره. */
  const money = (value: string) => (isAr ? `€ ${formatLocalizedDigits(value, "ar")}` : `€ ${value}`);

  /**
   * إنشاء طلب الدفع على الخادم:
   * - إن كان مفتاح Mollie مضبوطاً يصير عندنا checkoutUrl ونحوّل المستخدم لصفحة الدفع.
   * - إن لم يكن مضبوطاً (الوضع الحالي) يعيد الخادم بيانات التحويل البنكي + رمز مرجعي.
   * لا "نجاح وهمي" — أي فشل يظهر كخطأ صريح للمستخدم.
   */
  const handleCheckout = async () => {
    const plan = selectedPlan;
    if (!plan) return;
    setCheckoutLoading(true);
    setCheckoutError(false);
    try {
      const res = await fetch("/api/payments/create-checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "membership", planId: planIdFor(plan), locale }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setCheckoutError(true);
        return;
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setBankInfo({
        reference: String(data.paymentReference ?? ""),
        amount: String(data.amount ?? planAmountFor(plan)),
        accountName: String(data.bankAccount?.accountName ?? ""),
        iban: String(data.bankAccount?.iban ?? ""),
        bic: String(data.bankAccount?.bic ?? ""),
        bankName: String(data.bankAccount?.bankName ?? ""),
      });
    } catch {
      setCheckoutError(true);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const closeCheckout = () => {
    setBankInfo(null);
    setCheckoutError(false);
    setSelectedPlan(null);
  };

  const dir = isAr ? "rtl" : "ltr";

  return (
    <div dir={dir} className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12">
      <div className="w-full max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 space-y-12">
        {/* Back Navigation */}
        <div>
          <Link
            href={`/${locale}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isAr ? "العودة إلى الرئيسية" : isNl ? "Terug naar Home" : "Back to Home"}</span>
          </Link>
        </div>

        {/* Redirect Reason Banner (when redirected from a locked service) */}
        <Suspense fallback={null}>
          <PricingReasonBanner />
        </Suspense>

        {/* Header */}
        <div className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold px-4 py-1.5 rounded-full border border-amber-500/20">
            <Crown className="w-3.5 h-3.5" />
            <span>
              {isAr ? "عضوية الجالية وباقات الأعمال" : isNl ? "Lidmaatschap & Zakelijke Pakketten" : "Membership & Business Plans"}
            </span>
          </div>

          <h1 className="text-3xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            {isAr ? "مبالغ رمزية بقيمة حقيقية... لك وللجالية" : isNl ? "Symbolische bedragen, maximale waarde" : "Small Contributions, Maximum Value"}
          </h1>

          <p className="text-slate-600 dark:text-slate-300 text-sm md:text-base leading-relaxed">
            {isAr
              ? "اشترك في العضوية الذهبية واستفد من خدمات الذكاء الاصطناعي وخصومات المتاجر، أو وثّق نشاطك التجاري في دليل الأعمال الهولندي. جميع الاشتراكات تساهم في صندوق الجالية وتطوير المنصة."
              : isNl
              ? "Word VIP-lid en profiteer van onbeperkte AI-hulp en kortingen, of promoot uw onderneming in onze bedrijvengids. Uw bijdrage ondersteunt de gemeenschap."
              : "Become a VIP member to unlock unlimited AI letter explanations and merchant discounts, or list your business in our Dutch-Syrian directory."}
          </p>

          {/* Billing Switcher */}
          <div className="inline-flex items-center bg-slate-200 dark:bg-slate-800 p-1.5 rounded-2xl">
            <button
              onClick={() => setBillingCycle("monthly")}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                billingCycle === "monthly"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {isAr ? "اشتراك شهري" : isNl ? "Maandelijks" : "Monthly"}
            </button>
            <button
              onClick={() => setBillingCycle("yearly")}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                billingCycle === "yearly"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              <span>{isAr ? "اشتراك سنوي" : isNl ? "Jaarlijks" : "Yearly"}</span>
              <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded-md font-black">
                {isAr ? "وفر شهرين" : isNl ? "2 mnd gratis" : "2 mo free"}
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1: Free Member */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {isAr ? "عضوية عادية" : isNl ? "Gratis Lid" : "Free Member"}
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {isAr ? "عضو مسجل" : isNl ? "Standaard Lid" : "Community Member"}
                </h3>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-slate-900 dark:text-white">€ 0</span>
                <span className="text-xs text-slate-400 font-medium">/ {isAr ? "دائماً مجاناً" : isNl ? "gratis" : "free"}</span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? "الوصول الأساسي لمحتوى وأخبار المنصة ودليل الخدمات." : isNl ? "Basis toegang tot nieuws en de dienstengids." : "Basic access to community news and directory."}
              </p>

              <div className="space-y-2.5 pt-4 border-t text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "تصفح الأخبار والفعاليات" : isNl ? "Toegang tot nieuws & evenementen" : "Browse news & events"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "٣ عمليات فحص مجانية للرسائل الحكومية" : isNl ? "3 gratis scans voor brieven" : "3 free letter scans"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "بطاقة عضوية إلكترونية رقمية" : isNl ? "Digitale lidmaatschapskaart" : "Digital membership card"}</span>
                </div>
              </div>
            </div>

            <button
              disabled
              className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-400 font-bold text-xs rounded-xl cursor-default"
            >
              {isAr ? "خطتك الحالية" : isNl ? "Huidige plan" : "Current Plan"}
            </button>
          </div>

          {/* Card 2: SGN VIP (Featured) */}
          <div className="bg-gradient-to-b from-amber-500/10 via-white to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 rounded-3xl p-6 border-2 border-amber-500 shadow-xl relative flex flex-col justify-between space-y-6">
            <div className="absolute -top-3.5 right-6 bg-amber-500 text-slate-950 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow">
              {isAr ? "الأكثر فائدة وشعبية" : isNl ? "Meest Populair" : "Most Popular"}
            </div>

            <div className="space-y-4">
              <div>
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  <span>SGN VIP Plus</span>
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {isAr ? "العضوية الذهبية" : isNl ? "Gouden Lidmaatschap" : "Gold VIP Membership"}
                </h3>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-slate-900 dark:text-white">
                  € {isAr ? formatLocalizedDigits(billingCycle === "monthly" ? vipMonthly : vipYearly, "ar") : (billingCycle === "monthly" ? vipMonthly : vipYearly)}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  / {billingCycle === "monthly" ? (isAr ? "شهرياً" : isNl ? "maand" : "month") : (isAr ? "سنوياً" : isNl ? "jaar" : "year")}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isAr 
                  ? "فحص غير محدود لجميع أوراقك الرسمية مع خصومات حقيقية في المطاعم والمتاجر."
                  : isNl
                  ? "Onbeperkt brieven scannen via AI en exclusieve kortingen bij aangesloten zaken."
                  : "Unlimited AI official letter explanation and exclusive discounts at partner stores."}
              </p>

              <div className="space-y-2.5 pt-4 border-t text-xs">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold">
                  <Check className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "فحص وتحليل غير محدود للرسائل الحكومية" : isNl ? "Onbeperkt brieven scannen (AI)" : "Unlimited AI letter scanning"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold">
                  <Check className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "بطاقة الخصومات الحصرية (٥٪ إلى ٢٥٪)" : isNl ? "Kortingspas bij Syrische winkels & horeca" : "5% to 25% partner discounts"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "إضافة البطاقة لـ Apple Wallet & Google Wallet" : isNl ? "Apple Wallet & Google Wallet ondersteuning" : "Apple & Google Wallet digital pass"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "شارة VIP ذهبية موثقة وأولوية في الفعاليات" : isNl ? "VIP badge & voorrang bij evenementen" : "Verified VIP badge & priority"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "تحميل سيرة ذاتية هولندية مجاناً" : isNl ? "Gratis Nederlands CV downloaden" : "Free Dutch CV downloads"}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedPlan("vip")}
              className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-black text-xs rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{isAr ? "ترقية إلى VIP الذهبية" : isNl ? "Word VIP Lid" : "Upgrade to VIP"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 3: Business Silver */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{isAr ? "للشركات والمشاريع" : isNl ? "Zakelijk" : "Business"}</span>
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {isAr ? "باقة الأعمال الفضية" : isNl ? "Zilver Zakelijk" : "Silver Business"}
                </h3>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-slate-900 dark:text-white">
                  € {isAr ? formatLocalizedDigits("15", "ar") : "15"}
                </span>
                <span className="text-xs text-slate-400 font-medium">/ {isAr ? "شهرياً" : isNl ? "maand" : "month"}</span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? "لأصحاب المتاجر والمطاعم والمهنيين لجذب الزبائن السوريين." : isNl ? "Voor winkels, horeca en dienstverleners in Nederland." : "For shops, restaurants, and service providers."}
              </p>

              <div className="space-y-2.5 pt-4 border-t text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "إدراج في دليل الخدمات الرسمي" : isNl ? "Vermelding in officiële bedrijvengids" : "Listed in official directory"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "شارة «نشاط موثق من الجالية ✅»" : isNl ? "Geverifieerd Gemeenschapsbedrijf label" : "Verified Community Partner badge"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "رابط مباشر للواتساب والهاتف" : isNl ? "Directe WhatsApp- en belknop" : "Direct WhatsApp & call links"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "تحديد موقع محلك على الخريطة التفاعلية" : isNl ? "Locatie op interactieve kaart" : "Pinpoint on interactive map"}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedPlan("silver")}
              className="w-full py-3 bg-slate-900 hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
            >
              {isAr ? "تسجيل باقة فضية (١٥ €)" : isNl ? "Kies Zilver (€ 15)" : "Choose Silver (€ 15)"}
            </button>
          </div>

          {/* Card 4: Business Gold */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{isAr ? "إعلانات ونمو مميز" : isNl ? "Premium Zakelijk" : "Growth Partner"}</span>
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {isAr ? "باقة الأعمال الذهبية" : isNl ? "Goud Zakelijk" : "Gold Business"}
                </h3>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-slate-900 dark:text-white">
                  € {isAr ? formatLocalizedDigits("49", "ar") : "49"}
                </span>
                <span className="text-xs text-slate-400 font-medium">/ {isAr ? "شهرياً" : isNl ? "maand" : "month"}</span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? "حضور تسويقي بارز مع بانر إعلاني وإشعارات موجهة للمقاطعات." : isNl ? "Maximale zichtbaarheid met advertentiebanner en pushberichten." : "Maximum visibility with top ranking, banner, and targeted notifications."}
              </p>

              <div className="space-y-2.5 pt-4 border-t text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "تثبيت في قمة نتائج البحث والدليل" : isNl ? "Bovenaan zoekresultaten & gids" : "Pinned at top of directory"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "بانر إعلاني في واجهة الموقع والتطبيق" : isNl ? "Banner op homepage & app" : "Banner on homepage & app"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "إشعار موجه Push Notification للمقاطعة" : isNl ? "Gerichte pushmelding per provincie" : "Geo-targeted push notifications"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "نشر عرضك الخاص في شبكة الخصومات" : isNl ? "Exclusieve aanbieding op kortingenpagina" : "Featured deal on discounts page"}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedPlan("gold")}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition-all cursor-pointer"
            >
              {isAr ? "تسجيل باقة ذهبية (٤٩ €)" : isNl ? "Kies Goud (€ 49)" : "Choose Gold (€ 49)"}
            </button>
          </div>
        </div>

        {/* Solidarity Fund Info Card */}
        <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-3xl p-8 flex flex-col md:flex-row items-center gap-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-8 h-8" />
          </div>
          <div className="space-y-2 text-center md:text-start">
            <h4 className="text-lg font-black text-slate-900 dark:text-white">
              {isAr ? "أين تذهب مبالغ الاشتراكات الرمزية؟" : isNl ? "Waar gaat uw symbolische bijdrage heen?" : "Where do your contributions go?"}
            </h4>
            <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              {isAr
                ? "تتوزع العائدات بشفافية كاملة: جزء يغطي تكاليف السيرفرات والبنية التحتية والذكاء الاصطناعي وتطوير التطبيق، والجزء الآخر يذهب مباشرة لصندوق الجالية السورية في هولندا لدعم الأسر المتعثرة في الحالات الطارئة والأنشطة الثقافية والتعليمية للجيل القادم."
                : isNl
                ? "De inkomsten worden transparant gebruikt voor serverkosten, AI-infrastructuur en app-ontwikkeling, en vloeien rechtstreeks terug naar het gemeenschapsfonds ter ondersteuning van sociale projecten en de taalacademie."
                : "Contributions transparently support platform hosting, AI APIs, and mobile app maintenance, while directly funding the Syrian Community Fund for emergency assistance and educational programs."}
            </p>
          </div>
        </div>

        {/* Checkout Modal — طلب دفع حقيقي على الخادم: تحويل بنكي بلا مفتاح، Mollie عند توفّره */}
        {selectedPlan && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-5 border border-slate-200 dark:border-slate-800 shadow-2xl animate-in zoom-in-95 duration-200">
              {bankInfo ? (
                <>
                  <div className="text-center space-y-2">
                    <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
                      <Landmark className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">{t("bankTitle")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{t("bankIntro")}</p>
                  </div>

                  <dl className="space-y-2 text-xs bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("amountLabel")}</dt>
                      <dd className="font-black text-slate-900 dark:text-white">{money(bankInfo.amount)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("referenceLabel")}</dt>
                      <dd className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{bankInfo.reference}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("accountNameLabel")}</dt>
                      <dd className="font-bold text-slate-900 dark:text-white text-end">{bankInfo.accountName}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("ibanLabel")}</dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white">{bankInfo.iban}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("bicLabel")}</dt>
                      <dd className="font-mono text-slate-900 dark:text-white">{bankInfo.bic}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t("bankNameLabel")}</dt>
                      <dd className="font-bold text-slate-900 dark:text-white">{bankInfo.bankName}</dd>
                    </div>
                  </dl>

                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{t("bankNote")}</p>

                  <button
                    onClick={closeCheckout}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition-all cursor-pointer"
                  >
                    {t("close")}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-center space-y-2">
                    <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
                      <CreditCard className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white">{t("title")}</h3>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {planNameFor(selectedPlan)} · {money(planAmountFor(selectedPlan))}
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4">
                    {t("note")}
                  </p>

                  {checkoutError && (
                    <p className="text-xs font-bold text-red-600 dark:text-red-400">{t("error")}</p>
                  )}

                  <div className="space-y-2">
                    <button
                      onClick={handleCheckout}
                      disabled={checkoutLoading}
                      className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {checkoutLoading ? (
                        <span>{t("working")}</span>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>{t("continue")}</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={closeCheckout}
                      className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                    >
                      {t("cancel")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
