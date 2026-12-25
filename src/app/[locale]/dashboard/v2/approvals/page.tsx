import { prisma } from "@/lib/db";
import { V2Shell } from "@/components/dashboard/v2-shell";
import ApprovalsDashboard, {
  type ApprovalItem,
} from "@/components/dashboard/approvals-dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardApprovalsPage() {
  const posts = await prisma.post.findMany({
    where: {
      OR: [{ published: false }, { status: { in: ["draft", "pending", "changes_requested"] } }],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { author: { select: { name: true, email: true } } },
  });

  const initialItems: ApprovalItem[] = posts.map((p) => ({
    id: p.id,
    titleAr: p.title,
    excerptAr: p.excerpt || "",
    type: "MEDIA_POST",
    submittedBy: p.author?.name || p.author?.email || "SGN",
    status: p.status,
    facebookPostId: p.facebookPostId,
  }));

  return (
    <V2Shell active="approvals" section="Approvals">
      <ApprovalsDashboard initialItems={initialItems} />
    </V2Shell>
  );
}

