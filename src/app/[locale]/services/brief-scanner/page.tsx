import BriefScannerClient from "./brief-scanner-client";
import { enforceServicePageAccess } from "@/lib/service-gate";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { ServiceDisabledNotice } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

export default async function BriefScannerPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(await isFeatureEnabled("brief_scanner"))) {
    return <ServiceDisabledNotice locale={locale} featureKey="brief_scanner" />;
  }
  await enforceServicePageAccess(locale, "scan_letter", false);
  return <BriefScannerClient />;
}
