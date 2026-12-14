import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export interface FeatureFlagDef {
  id: string;
  key: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  category: "active_core" | "smart_tools" | "economic" | "community";
  isEnabled: boolean;
  isVisible: boolean;
  routePath: string;
  apiPrefix: string | null;
  sortOrder: number;
  description: string;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlagDef[] = [
  // الخدمتان المجانيتان الوحيدتان النشطتان والمظهرتان افتراضياً: مواقيت الصلاة + دليل الطوارئ (SOS).
  // بقية الخدمات (ومنها بطاقة العضوية والتحقق والخصومات) معطّلة ومخفية حتى الإطلاق الرسمي.
  {
    id: "ff_prayers",
    key: "prayers",
    nameAr: "مواقيت الصلاة", // i18n-ignore
    nameNl: "Gebedstijden",
    nameEn: "Prayer Times",
    category: "active_core",
    isEnabled: true,
    isVisible: true,
    routePath: "/prayers",
    apiPrefix: "/api/prayers",
    sortOrder: 1,
    description: "خدمة مجانية بالكامل ومفتوحة للجميع دون تسجيل دخول.", // i18n-ignore
  },
  {
    id: "ff_solidarity",
    key: "solidarity",
    nameAr: "صندوق التكافل والإغاثة", // i18n-ignore
    nameNl: "Solidariteitsfonds (ANBI)",
    nameEn: "Solidarity & Relief Fund",
    category: "active_core",
    isEnabled: false,
    isVisible: false,
    routePath: "/solidarity",
    apiPrefix: "/api/donate",
    sortOrder: 2,
    description: "صندوق التكافل الاجتماعي والإغاثة الإنسانية المعتمد.", // i18n-ignore
  },
  {
    id: "ff_membership_card",
    key: "membership_card",
    nameAr: "بطاقة العضوية والخصومات الرقمية", // i18n-ignore
    nameNl: "Digitale Lidmaatschapspas",
    nameEn: "Digital Membership Card",
    category: "active_core",
    isEnabled: false,
    isVisible: false,
    routePath: "/membership-card",
    apiPrefix: "/api/membership-cards",
    sortOrder: 3,
    description: "إصدار وعرض البطاقة الرقمية لأعضاء الجالية مع رمز QR.", // i18n-ignore
  },
  {
    id: "ff_discounts",
    key: "discounts",
    nameAr: "شبكة الخصومات", // i18n-ignore
    nameNl: "Korting Netwerk",
    nameEn: "Discounts Network",
    category: "active_core",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/discounts",
    apiPrefix: "/api/partners",
    sortOrder: 4,
    description: "دليل العروض والخصومات المعتمدة لدى شركاء الجالية.", // i18n-ignore
  },
  {
    id: "ff_verify_card",
    key: "verify_card",
    nameAr: "التحقق من بطاقة العضوية", // i18n-ignore
    nameNl: "Lidmaatschapspas Verificatie",
    nameEn: "Membership Card Verification",
    category: "active_core",
    isEnabled: false,
    isVisible: false,
    routePath: "/verify-card",
    apiPrefix: "/api/membership-cards/verify",
    sortOrder: 5,
    description: "بوابة الشركاء والزوار للتحقق الفوري عبر QR أو رقم البطاقة.", // i18n-ignore
  },
  {
    id: "ff_pricing",
    key: "pricing",
    nameAr: "الخطط والعضويات", // i18n-ignore
    nameNl: "Lidmaatschap & Plannen",
    nameEn: "Membership Plans",
    category: "active_core",
    isEnabled: false,
    isVisible: false,
    routePath: "/pricing",
    apiPrefix: "/api/payments",
    sortOrder: 6,
    description: "باقات الانتساب والعضويات الداعمة والسنوية.", // i18n-ignore
  },

  // All other services DISABLED & HIDDEN until partner contracts are signed
  {
    id: "ff_brief_scanner",
    key: "brief_scanner",
    nameAr: "قارئ ومترجم الرسائل الرسمية (AI)", // i18n-ignore
    nameNl: "Brieven Scanner (AI)",
    nameEn: "Official Letter Scanner (AI)",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/brief-scanner",
    apiPrefix: "/api/ai/scan-letter",
    sortOrder: 7,
    description: "قراءة وترجمة الرسائل الرسمية بالذكاء الاصطناعي — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_cv_builder",
    key: "cv_builder",
    nameAr: "صانع السيرة الذاتية والرسائل", // i18n-ignore
    nameNl: "CV & Motivatiebrief Maker",
    nameEn: "CV & Motivation Letter Builder",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/cv-builder",
    apiPrefix: null,
    sortOrder: 8,
    description: "إنشاء السيرة الذاتية الهولندية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_inburgering",
    key: "inburgering",
    nameAr: "بوابة التحضير للاندماج (KNM)", // i18n-ignore
    nameNl: "Inburgering & KNM Portaal",
    nameEn: "Inburgering & KNM Hub",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/inburgering",
    apiPrefix: "/api/inburgering",
    sortOrder: 9,
    description: "اختبارات وتدريبات الاندماج والجنسية الهولندية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_jobs",
    key: "jobs",
    nameAr: "منصة الوظائف والتدريب المهني", // i18n-ignore
    nameNl: "Vacatures & Stages",
    nameEn: "Jobs & Internships",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/jobs",
    apiPrefix: "/api/jobs",
    sortOrder: 10,
    description: "فرص العمل والتدريب المهني — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_toeslagen_calculator",
    key: "toeslagen_calculator",
    nameAr: "حاسبة المساعدات الحكومية (Toeslagen)", // i18n-ignore
    nameNl: "Toeslagen Calculator",
    nameEn: "Toeslagen Calculator",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/toeslagen-calculator",
    apiPrefix: null,
    sortOrder: 11,
    description: "حساب الإعانات الحكومية الهولندية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_spreekuur",
    key: "spreekuur",
    nameAr: "الاستشارات القانونية والاجتماعية (Spreekuur)", // i18n-ignore
    nameNl: "Spreekuur Consultaties",
    nameEn: "Spreekuur Consultations",
    category: "smart_tools",
    isEnabled: false,
    isVisible: false,
    routePath: "/spreekuur",
    apiPrefix: null,
    sortOrder: 12,
    description: "مواعيد الاستشارات القانونية والاجتماعية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_zzp",
    key: "zzp",
    nameAr: "دليل رواد الأعمال ومولّد الفواتير (ZZP)", // i18n-ignore
    nameNl: "ZZP & Factuur Hub",
    nameEn: "ZZP & Invoice Hub",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/zzp",
    apiPrefix: null,
    sortOrder: 13,
    description: "خدمات المستقلين وإصدار الفواتير — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_besparen",
    key: "besparen",
    nameAr: "المشتريات الجماعية وحاسبة التوفير", // i18n-ignore
    nameNl: "Bespaar & Collectief Inkopen",
    nameEn: "Group Purchasing & Savings",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/besparen",
    apiPrefix: "/api/collective-deals",
    sortOrder: 14,
    description: "مشتريات جماعية وتخفيضات الطاقة والتأمين — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_bazaar",
    key: "bazaar",
    nameAr: "سوق الأسر المنتجة والمأكولات", // i18n-ignore
    nameNl: "Thuiskeukens & Bazaar",
    nameEn: "Home Producers Bazaar",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/bazaar",
    apiPrefix: "/api/bazaar",
    sortOrder: 15,
    description: "منصة الأسر المنتجة والمأكولات المنزلية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_b2b",
    key: "b2b",
    nameAr: "شبكة التجارة البينية والجملة (B2B)", // i18n-ignore
    nameNl: "B2B Groothandel Netwerk",
    nameEn: "B2B Wholesale Network",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/b2b",
    apiPrefix: "/api/suppliers",
    sortOrder: 16,
    description: "ربط المتاجر والمطاعم بالموردين — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_academy",
    key: "academy",
    nameAr: "أكاديمية التدريب المهني (VCA / HACCP)", // i18n-ignore
    nameNl: "Vakacademie & Certificaten",
    nameEn: "VCA & HACCP Academy",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/academy",
    apiPrefix: "/api/courses",
    sortOrder: 17,
    description: "دورات وشهادات السلامة المهنية والضيافة — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_cashback",
    key: "cashback",
    nameAr: "برنامج الاسترداد النقدي (Cashback)", // i18n-ignore
    nameNl: "Cashback Programma",
    nameEn: "Cashback Rewards",
    category: "economic",
    isEnabled: false,
    isVisible: false,
    routePath: "/services/cashback",
    apiPrefix: null,
    sortOrder: 18,
    description: "استرداد نقدي لدى شركاء الجالية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_marktplaats",
    key: "marktplaats",
    nameAr: "سوق الجالية والأثاث المجاني", // i18n-ignore
    nameNl: "Gratis Meubels & Marktplaats",
    nameEn: "Community Free Furniture Markt",
    category: "community",
    isEnabled: false,
    isVisible: false,
    routePath: "/marktplaats",
    apiPrefix: "/api/marketplace",
    sortOrder: 19,
    description: "تبرع وتبادل الأثاث المجاني بين أبناء الجالية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_map",
    key: "map",
    nameAr: "خريطة المراكز وأعضاء الجالية", // i18n-ignore
    nameNl: "Kaart & Ledenlijst",
    nameEn: "Centers Map & Members Directory",
    category: "community",
    isEnabled: false,
    isVisible: false,
    routePath: "/map",
    apiPrefix: "/api/members/directory",
    sortOrder: 20,
    description: "خريطة المراكز ودليل الأعضاء والخدمات المهنية — قيد التفعيل قريباً.", // i18n-ignore
  },
  {
    id: "ff_emergency",
    key: "emergency",
    nameAr: "دليل الطوارئ (SOS)", // i18n-ignore
    nameNl: "Noodhulp & SOS-gids",
    nameEn: "Emergency Directory (SOS)",
    category: "active_core",
    isEnabled: true,
    isVisible: true,
    routePath: "/emergency",
    apiPrefix: "/api/emergency",
    sortOrder: 21,
    description: "أرقام الطوارئ والخدمات الإنسانية العاجلة — خدمة مجانية مفتوحة للجميع.", // i18n-ignore
  },
  {
    id: "ff_services_mega_menu",
    key: "services_mega_menu",
    nameAr: "قائمة كافة الخدمات والميزات", // i18n-ignore
    nameNl: "Menu Diensten & Tools",
    nameEn: "Services & Tools Mega Menu",
    category: "community",
    isEnabled: false,
    isVisible: false,
    routePath: "/services",
    apiPrefix: null,
    sortOrder: 22,
    description: "المفتاح الرئيسي لقائمة كافة الخدمات والميزات وصفحة /services — مغلق حتى الإطلاق الرسمي.", // i18n-ignore
  },
];

export const ACTIVE_DEFAULT_FEATURE_KEYS = new Set(
  DEFAULT_FEATURE_FLAGS.filter((f) => f.isEnabled && f.isVisible).map((f) => f.key)
);

export type FeatureFlagSnapshot = Record<
  string,
  { isEnabled: boolean; isVisible: boolean; nameAr: string; routePath: string | null }
>;

const DEFAULT_SNAPSHOT: FeatureFlagSnapshot = Object.fromEntries(
  DEFAULT_FEATURE_FLAGS.map((f) => [
    f.key,
    {
      isEnabled: f.isEnabled,
      isVisible: f.isVisible,
      nameAr: f.nameAr,
      routePath: f.routePath,
    },
  ])
);

const CACHE_TTL_MS = 10_000;
let cachedRows: FeatureFlagDef[] | null = null;
let cachedAt = 0;

export function invalidateFeatureFlagsCache() {
  cachedRows = null;
  cachedAt = 0;
}

export function getDefaultFeatureFlagsMap(): FeatureFlagSnapshot {
  return { ...DEFAULT_SNAPSHOT };
}

export async function ensureFeatureFlagsSeeded(): Promise<void> {
  try {
    const existing = await prisma.featureFlag.findMany({
      select: { key: true },
    });
    const existingKeys = new Set(existing.map((r) => r.key));
    const missing = DEFAULT_FEATURE_FLAGS.filter((f) => !existingKeys.has(f.key));
    if (missing.length > 0) {
      for (const item of missing) {
        await prisma.featureFlag.upsert({
          where: { key: item.key },
          update: {},
          create: {
            id: item.id,
            key: item.key,
            nameAr: item.nameAr,
            nameNl: item.nameNl,
            nameEn: item.nameEn,
            category: item.category,
            isEnabled: item.isEnabled,
            isVisible: item.isVisible,
            routePath: item.routePath,
            apiPrefix: item.apiPrefix,
            sortOrder: item.sortOrder,
            description: item.description,
          },
        });
      }
    }
  } catch {
    // Ignore seeding errors if table doesn't exist yet during early unit tests
  }
}

export async function getAllFeatureFlags(forceRefresh = false): Promise<FeatureFlagDef[]> {
  const now = Date.now();
  if (!forceRefresh && cachedRows && now - cachedAt < CACHE_TTL_MS) {
    return cachedRows;
  }

  try {
    let rows = await prisma.featureFlag.findMany({
      orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    });
    if (rows.length < DEFAULT_FEATURE_FLAGS.length) {
      await ensureFeatureFlagsSeeded();
      rows = await prisma.featureFlag.findMany({
        orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
      });
    }
    if (rows.length > 0) {
      const mapped: FeatureFlagDef[] = rows.map((r) => ({
        id: r.id,
        key: r.key,
        nameAr: r.nameAr,
        nameNl: r.nameNl ?? "",
        nameEn: r.nameEn ?? "",
        category: (r.category as FeatureFlagDef["category"]) || "community",
        isEnabled: Boolean(r.isEnabled),
        isVisible: Boolean(r.isVisible),
        routePath: r.routePath ?? "",
        apiPrefix: r.apiPrefix ?? null,
        sortOrder: r.sortOrder,
        description: r.description ?? "",
      }));
      cachedRows = mapped;
      cachedAt = now;
      return mapped;
    }
  } catch {
    // Fall back safely to code defaults
  }

  return DEFAULT_FEATURE_FLAGS;
}

export async function getFeatureFlagsSnapshot(): Promise<FeatureFlagSnapshot> {
  const rows = await getAllFeatureFlags();
  const snapshot: FeatureFlagSnapshot = {};
  for (const row of rows) {
    snapshot[row.key] = {
      isEnabled: row.isEnabled,
      isVisible: row.isVisible,
      nameAr: row.nameAr,
      routePath: row.routePath,
    };
  }
  return snapshot;
}

export async function isFeatureEnabled(key: string): Promise<boolean> {
  const rows = await getAllFeatureFlags();
  const found = rows.find((r) => r.key === key);
  if (found) return found.isEnabled;
  const fallback = DEFAULT_FEATURE_FLAGS.find((r) => r.key === key);
  return fallback ? fallback.isEnabled : false;
}

export async function isFeatureVisible(key: string): Promise<boolean> {
  const rows = await getAllFeatureFlags();
  const found = rows.find((r) => r.key === key);
  if (found) return found.isEnabled && found.isVisible;
  const fallback = DEFAULT_FEATURE_FLAGS.find((r) => r.key === key);
  return fallback ? fallback.isEnabled && fallback.isVisible : false;
}

export const SERVICE_DISABLED_MESSAGE = "الخدمة متوقفة مؤقتاً لحين التفعيل"; // i18n-ignore

/**
 * Protects `/api/*` endpoints tied to feature-flagged services.
 * Returns a 403 JSON response when the feature flag is disabled, or `null` when enabled.
 */
export async function guardFeatureApi(key: string): Promise<NextResponse | null> {
  const enabled = await isFeatureEnabled(key);
  if (enabled) return null;
  return NextResponse.json(
    {
      error: SERVICE_DISABLED_MESSAGE,
      message: SERVICE_DISABLED_MESSAGE,
      code: "FEATURE_DISABLED",
      featureKey: key,
    },
    { status: 403 }
  );
}
