import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";

const ACTION_TO_STATUS: Record<string, "approved" | "changes_requested" | "rejected"> = {
  approve: "approved",
  approved: "approved",
  request_changes: "changes_requested",
  changes_requested: "changes_requested",
  reject: "rejected",
  rejected: "rejected",
};

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getUserAuthContext(session.user.id);
  const isChairman = Boolean(ctx && (ctx.isSystemOwner || ctx.role === "admin" || ctx.roleLevel <= 1));
  if (!isChairman || !ctx) {
    return NextResponse.json({ error: "Only Board Chair can review proposals" }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const rawAction = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";
    const nextStatus = ACTION_TO_STATUS[rawAction];

    if (!nextStatus) {
      return NextResponse.json(
        { error: "Invalid action. Allowed: approve, request_changes, reject" },
        { status: 400 }
      );
    }

    const chairmanComment =
      typeof body?.chairmanComment === "string" ? body.chairmanComment.trim().slice(0, 1000) : null;

    const updated = await prisma.workProposal.update({
      where: { id },
      data: {
        status: nextStatus,
        chairmanComment,
        reviewedById: ctx.id,
        reviewedAt: new Date(),
      },
      include: {
        unit: { select: { id: true, code: true, nameAr: true } },
      },
    });

    await recordAuditLog({
      userId: ctx.id,
      action: "PROPOSAL_REVIEW",
      targetTable: "work_proposals",
      targetId: updated.id,
      details: `Reviewed proposal "${updated.title}" -> ${nextStatus}`,
    });

    return NextResponse.json({ ok: true, proposal: updated });
  } catch (err) {
    logger.error("API/proposals/[id]/review", "PATCH error:", err);
    return NextResponse.json({ error: "Failed to review proposal" }, { status: 500 });
  }
}
