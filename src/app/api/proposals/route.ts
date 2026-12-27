import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import nodemailer from "nodemailer";

async function notifyBoardChairByEmail(proposalTitle: string, unitName: string, authorName: string) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const chairEmail = process.env.BOARD_CHAIR_EMAIL || process.env.SMTP_USER || "info@sy-nl.com";
  if (!host || !user || !pass) return;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || user,
      to: chairEmail,
      subject: `خطة عمل جديدة للمراجعة: ${proposalTitle}`, // i18n-ignore
      text: `تم رفع خطة عمل جديدة من ${unitName} بواسطة ${authorName}.\nالعنوان: ${proposalTitle}\nيرجى المراجعة عبر لوحة الإدارة (Approve / Request Changes / Reject).`, // i18n-ignore
    });
  } catch (err) {
    logger.error("API/proposals", "SMTP notification error:", err);
  }
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getUserAuthContext(session.user.id);
  if (!ctx || ctx.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const isChairman = ctx.isSystemOwner || ctx.role === "admin" || ctx.roleLevel <= 1;

  // Strict office isolation: non-chairman users only see proposals for their own assigned unit(s)
  let allowedUnitIds: string[] | null = null;
  if (!isChairman) {
    const assignments = await prisma.unitAssignment.findMany({
      where: { userId: ctx.id, status: "active" },
      select: { unitId: true },
    });
    let unitIds = assignments.map((a) => a.unitId);
    if (unitIds.length === 0 && ctx.departmentId) {
      const units = await prisma.organizationalUnit.findMany({
        where: { departmentId: ctx.departmentId },
        select: { id: true },
      });
      unitIds = units.map((u) => u.id);
    }
    if (unitIds.length === 0) {
      return NextResponse.json({ proposals: [], isChairman: false });
    }
    allowedUnitIds = unitIds;
  }

  const proposals = await prisma.workProposal.findMany({
    where: allowedUnitIds ? { unitId: { in: allowedUnitIds } } : undefined,
    include: {
      unit: { select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true } },
    },
    orderBy: [{ createdAt: "desc" }],
    take: 100,
  });

  return NextResponse.json({ proposals, isChairman });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getUserAuthContext(session.user.id);
  if (!ctx || ctx.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const summary = typeof body?.summary === "string" ? body.summary.trim() : "";
    const details = typeof body?.details === "string" ? body.details.trim() : null;
    const budgetEstimate = typeof body?.budgetEstimate === "string" ? body.budgetEstimate.trim() : null;
    let unitId = typeof body?.unitId === "string" ? body.unitId.trim() : "";

    if (!title || !summary) {
      return NextResponse.json({ error: "Title and summary are required" }, { status: 400 });
    }

    if (!unitId) {
      const firstAssignment = await prisma.unitAssignment.findFirst({
        where: { userId: ctx.id, status: "active" },
        select: { unitId: true },
      });
      unitId = firstAssignment?.unitId || "";
    }

    if (!unitId) {
      return NextResponse.json({ error: "Office unitId is required" }, { status: 400 });
    }

    const unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
    if (!unit) {
      return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
    }

    const proposal = await prisma.workProposal.create({
      data: {
        unitId: unit.id,
        authorId: ctx.id,
        title,
        summary,
        details,
        budgetEstimate,
        status: "pending",
      },
      include: {
        unit: { select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true } },
      },
    });

    await recordAuditLog({
      userId: ctx.id,
      action: "PROPOSAL_CREATE",
      targetTable: "work_proposals",
      targetId: proposal.id,
      details: `Submitted proposal "${title}" for unit ${unit.code}`,
    });

    void notifyBoardChairByEmail(title, unit.nameAr, ctx.name || ctx.email || "Office Head");

    // إشعار مجلس الإدارة عبر نظام الإشعارات الجديد
    import("@/lib/notifications/service").then((n) =>
      n.notifyBoardChairAboutProposal({
        proposalId: proposal.id,
        proposalTitle: title,
        unitName: unit.nameAr,
        authorName: ctx.name || ctx.email || "Office Head",
      })
    );

    return NextResponse.json({ ok: true, proposal }, { status: 201 });
  } catch (err) {
    logger.error("API/proposals", "POST error:", err);
    return NextResponse.json({ error: "Failed to create proposal" }, { status: 500 });
  }
}

