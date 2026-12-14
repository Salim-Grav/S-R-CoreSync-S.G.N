"use client";

import { V2Shell } from "@/components/dashboard/v2-shell";
import { MembershipCardsManager } from "@/components/dashboard/membership-cards-manager";
import { InternalCardVerify } from "@/components/dashboard/internal-card-verify";

export default function V2MembershipCardsPage() {
  return (
    <V2Shell active="membershipCards" section="community">
      <div className="space-y-6">
        <MembershipCardsManager />
        {/* التحقق الداخلي من البطاقات — داخل لوحة التحكم فقط حتى الإطلاق العام */}
        <InternalCardVerify />
      </div>
    </V2Shell>
  );
}
