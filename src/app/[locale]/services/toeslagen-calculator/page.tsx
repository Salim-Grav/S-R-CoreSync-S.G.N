import ToeslagenCalculatorClient from "./toeslagen-calculator-client";
import { enforceServicePageAccess } from "@/lib/service-gate";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { ServiceDisabledNotice } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

export default async function ToeslagenCalculatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(await isFeatureEnabled("toeslagen_calculator"))) {
    return <ServiceDisabledNotice locale={locale} featureKey="toeslagen_calculator" />;
  }
  await enforceServicePageAccess(locale, "toeslagen_calculator", false);
  return <ToeslagenCalculatorClient />;
}
