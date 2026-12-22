import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { canActorManageTarget } from "@/lib/org-rbac";

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx || !ctx.flags.canManageDepartmentMembers) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, roleLevel: true, departmentId: true, isSystemOwner: true },
    });
    if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && target.departmentId !== ctx.departmentId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const assignments = await prisma.unitAssignment.findMany({
        where: { userId: id, status: "active" },
        include: {
            unit: {
                select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true, kind: true },
            },
        },
        orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(assignments);
}

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx || !ctx.flags.canManageDepartmentMembers) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, roleLevel: true, departmentId: true, isSystemOwner: true },
    });
    if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && target.departmentId !== ctx.departmentId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { unitId, position, title, permissions, status = "active", notes } = body;

    if (!unitId || !position) {
        return NextResponse.json({ error: "unitId and position are required" }, { status: 400 });
    }

    const unit = await prisma.organizationalUnit.findUnique({
        where: { id: unitId },
        select: { id: true, departmentId: true },
    });
    if (!unit) return NextResponse.json({ error: "Unit not found" }, { status: 404 });

    const assignment = await prisma.unitAssignment.create({
        data: {
            unitId,
            targetType: "user",
            targetId: id,
            userId: id,
            position,
            title: title || null,
            permissions: typeof permissions === "object" ? JSON.stringify(permissions) : "{}",
            status,
            notes: notes || null,
            assignedById: ctx.id,
        },
        include: {
            unit: {
                select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true, kind: true },
            },
        },
    });

    await recordAuditLog({
        userId: ctx.id,
        action: "unit_assignment.create",
        targetTable: "UnitAssignment",
        targetId: assignment.id,
        details: { userId: id, unitId, position, title, status },
        req,
    });

    return NextResponse.json(assignment, { status: 201 });
}

export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx || !ctx.flags.canManageDepartmentMembers) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { assignmentId } = body;

    if (!assignmentId) {
        return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
    }

    const assignment = await prisma.unitAssignment.findUnique({
        where: { id: assignmentId },
        select: { id: true, userId: true, unitId: true, position: true },
    });
    if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });

    if (assignment.userId !== id) {
        return NextResponse.json({ error: "Assignment does not belong to this user" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, departmentId: true, isSystemOwner: true },
    });
    if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && target.departmentId !== ctx.departmentId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.unitAssignment.update({
        where: { id: assignmentId },
        data: { status: "inactive" },
    });

    await recordAuditLog({
        userId: ctx.id,
        action: "unit_assignment.delete",
        targetTable: "UnitAssignment",
        targetId: assignmentId,
        details: { userId: id, unitId: assignment.unitId, position: assignment.position },
        req,
    });

    return NextResponse.json({ success: true });
}
