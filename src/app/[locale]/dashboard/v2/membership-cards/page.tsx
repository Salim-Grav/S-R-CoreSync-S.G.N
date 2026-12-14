"use client";

import { V2Shell } from "@/components/dashboard/v2-shell";
import { MembershipCardsManager } from "@/components/dashboard/membership-cards-manager";

export default function V2MembershipCardsPage() {
  return (
    <V2Shell active="membershipCards" section="community">
      <MembershipCardsManager />
    </V2Shell>
  );
}
