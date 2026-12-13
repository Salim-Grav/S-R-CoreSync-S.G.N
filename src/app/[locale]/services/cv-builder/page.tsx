import CVBuilderClient from "./cv-builder-client";
import { enforceServicePageAccess } from "@/lib/service-gate";

export default async function CVBuilderPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await enforceServicePageAccess(locale, "cv_builder", false);
  return <CVBuilderClient />;
}
