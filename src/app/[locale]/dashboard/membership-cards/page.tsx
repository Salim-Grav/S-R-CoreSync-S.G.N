import { MembershipCardsManager } from "@/components/dashboard/membership-cards-manager";
import { InternalCardVerify } from "@/components/dashboard/internal-card-verify";

export default function DashboardMembershipCardsPage() {
  return (
    <div className="space-y-6">
      <MembershipCardsManager />
      <InternalCardVerify />
    </div>
  );
}
