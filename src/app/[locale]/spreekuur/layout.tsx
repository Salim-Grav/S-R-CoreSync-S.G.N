import type { ReactNode } from "react";
import { FeaturePageGate } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

export default async function SpreekuurLayout({ params, children }: { params: Promise<{ locale: string }>; children: ReactNode }) {
  const { locale } = await params;
  return <FeaturePageGate locale={locale} featureKey="spreekuur">{children}</FeaturePageGate>;
}
