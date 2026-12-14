import { Suspense } from "react";
import { VerifyCardClient } from "@/components/membership/verify-card-client";

export default function VerifyPassPartnerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <VerifyCardClient />
    </Suspense>
  );
}
