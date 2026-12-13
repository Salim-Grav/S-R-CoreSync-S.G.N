import ToeslagenCalculatorClient from "./toeslagen-calculator-client";
import { enforceServicePageAccess } from "@/lib/service-gate";

export default async function ToeslagenCalculatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await enforceServicePageAccess(locale, "toeslagen_calculator", false);
  return <ToeslagenCalculatorClient />;
}
