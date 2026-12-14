"use client";

import { V2Shell } from "@/components/dashboard/v2-shell";
import { FeatureFlagsManager } from "@/components/dashboard/feature-flags-manager";

export default function V2FeatureFlagsPage() {
  return (
    <V2Shell active="featureFlags" section="system">
      <FeatureFlagsManager />
    </V2Shell>
  );
}
