import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin, isEditor } from "@/lib/auth-helpers";
import { logger } from "@/lib/logger";

export async function GET() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || !(isAdmin(role) || isEditor(role))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: session?.user ? 403 : 401 });
  }

  const organizations = await prisma.partnerOrganization.findMany({
    orderBy: [{ createdAt: "desc" }],
    take: 200,
  });

  return NextResponse.json({ organizations });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orgName = typeof body?.orgName === "string" ? body.orgName.trim() : "";
    const kvkNumber = typeof body?.kvkNumber === "string" ? body.kvkNumber.trim() : "";
    const city = typeof body?.city === "string" ? body.city.trim() : "";
    const province = typeof body?.province === "string" ? body.province.trim() : "";
    const cooperationPlan = typeof body?.cooperationPlan === "string" ? body.cooperationPlan.trim() : "";
    const contactEmail = typeof body?.contactEmail === "string" ? body.contactEmail.trim() : "";
    const contactPhone = typeof body?.contactPhone === "string" ? body.contactPhone.trim() : null;
    const website = typeof body?.website === "string" ? body.website.trim() : null;

    if (!orgName || !kvkNumber || !city || !province || !cooperationPlan || !contactEmail) {
      return NextResponse.json({ error: "Missing required organization fields" }, { status: 400 });
    }

    const created = await prisma.partnerOrganization.create({
      data: {
        orgName,
        kvkNumber,
        city,
        province,
        cooperationPlan,
        contactEmail,
        contactPhone,
        website,
        status: "pending",
      },
    });

    return NextResponse.json({ ok: true, organization: created }, { status: 201 });
  } catch (err) {
    logger.error("API/partner-organizations", "POST error:", err);
    return NextResponse.json({ error: "Failed to register partner organization" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || !isAdmin(role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: session?.user ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const status = body?.status === "approved" || body?.status === "rejected" ? body.status : null;
    if (!id || !status) {
      return NextResponse.json({ error: "Invalid id or status" }, { status: 400 });
    }

    const updated = await prisma.partnerOrganization.update({
      where: { id },
      data: {
        status,
        reviewedById: session.user.id,
        reviewedAt: new Date(),
      },
    });

    return NextResponse.json({ ok: true, organization: updated });
  } catch (err) {
    logger.error("API/partner-organizations", "PATCH error:", err);
    return NextResponse.json({ error: "Failed to update organization" }, { status: 500 });
  }
}
