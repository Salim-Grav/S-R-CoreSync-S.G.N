import type { ReactNode } from "react";
import { FeaturePageGate } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

/**
 * المفتاح الرئيسي `services_mega_menu` يحمي صفحة دليل الخدمات /services وكل ما تحتها.
 * إعادة فتح القائمة الشاملة من لوحة التحكم (Feature Flags) تعيد الصفحة للعمل دفعة واحدة.
 */
export default async function ServicesLayout({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}) {
  const { locale } = await params;
  return (
    <FeaturePageGate locale={locale} featureKey="services_mega_menu">
      {children}
    </FeaturePageGate>
  );
}
