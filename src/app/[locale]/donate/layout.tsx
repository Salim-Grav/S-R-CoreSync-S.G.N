import type { ReactNode } from "react";
import { FeaturePageGate } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

export default async function DonateLayout({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}) {
  const { locale } = await params;
  return (
    <FeaturePageGate locale={locale} featureKey="solidarity">
      {children}
    </FeaturePageGate>
  );
}
