import CVBuilderClient from "./cv-builder-client";
import { enforceServicePageAccess } from "@/lib/service-gate";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { ServiceDisabledNotice } from "@/components/services/service-disabled-notice";

export const dynamic = "force-dynamic";

export default async function CVBuilderPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(await isFeatureEnabled("cv_builder"))) {
    return <ServiceDisabledNotice locale={locale} featureKey="cv_builder" />;
  }
  await enforceServicePageAccess(locale, "cv_builder", false);
  return <CVBuilderClient />;
}
