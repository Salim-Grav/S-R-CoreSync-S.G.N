import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { ensureCoreDepartments } from "@/lib/organization";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let departments = await prisma.department.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      _count: {
        select: { users: true, workPlans: true, posts: true },
      },
    },
  });

  if (departments.length === 0) {
    await ensureCoreDepartments();
    departments = await prisma.department.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        _count: {
          select: { users: true, workPlans: true, posts: true },
        },
      },
    });
  }

  return NextResponse.json({ departments });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || (!ctx.isSystemOwner && ctx.roleLevel > 1)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const nameAr = typeof body?.nameAr === "string" ? body.nameAr.trim() : "";
  const nameNl = typeof body?.nameNl === "string" ? body.nameNl.trim() : "";
  const nameEn = typeof body?.nameEn === "string" ? body.nameEn.trim() : "";
  const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") : "";

  if (!nameAr || !nameNl || !nameEn || !slug) {
    return NextResponse.json({ error: "All department fields and slug are required" }, { status: 400 });
  }

  try {
    const department = await prisma.department.create({
      data: { nameAr, nameNl, nameEn, slug },
    });
    await recordAuditLog({
      userId: ctx.id,
      action: "department.create",
      targetTable: "Department",
      targetId: department.id,
      details: { slug, nameAr },
      req,
    });
    return NextResponse.json({ department }, { status: 201 });
  } catch (e: any) {
    if (e?.code === "P2002") {
      return NextResponse.json({ error: "Department slug already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create department" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || (!ctx.isSystemOwner && ctx.roleLevel > 1)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Department id required" }, { status: 400 });

  const data: Record<string, string> = {};
  if (typeof body?.nameAr === "string" && body.nameAr.trim()) data.nameAr = body.nameAr.trim();
  if (typeof body?.nameNl === "string" && body.nameNl.trim()) data.nameNl = body.nameNl.trim();
  if (typeof body?.nameEn === "string" && body.nameEn.trim()) data.nameEn = body.nameEn.trim();

  const department = await prisma.department.update({ where: { id }, data });
  await recordAuditLog({
    userId: ctx.id,
    action: "department.update",
    targetTable: "Department",
    targetId: department.id,
    details: data,
    req,
  });
  return NextResponse.json({ department });
}
