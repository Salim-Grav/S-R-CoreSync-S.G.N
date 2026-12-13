import BriefScannerClient from "./brief-scanner-client";
import { enforceServicePageAccess } from "@/lib/service-gate";

export default async function BriefScannerPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await enforceServicePageAccess(locale, "scan_letter", false);
  return <BriefScannerClient />;
}
