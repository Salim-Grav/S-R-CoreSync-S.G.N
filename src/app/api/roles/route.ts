import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { requireAuthorize } from "@/lib/auth-helpers";
import { CORE_DEPARTMENTS, PERMISSION_FLAG_KEYS } from "@/lib/org-rbac";
import {
  AUDIT_UNIT_CODE,
  ORG_UNITS_SEED,
  UNIT_PERMISSION_KEYS,
  UNIT_PERMISSION_LABELS,
  UNIT_POSITIONS,
  getUserUnitAccess,
  isOrganizationManager,
} from "@/lib/org-structure";

export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // البوابة: requireAuthorize("organization.view") (حقل canViewReports) أو قيادة/إدارة أو عضو في وحدة تنظيمية
  const canViewByPermission = await requireAuthorize(sessionUser?.id, "organization.view");
  const access = await getUserUnitAccess(ctx.id);
  const allowed =
    canViewByPermission ||
    isOrganizationManager(ctx) ||
    ctx.roleLevel <= 2 ||
    access.entries.length > 0;
  if (!allowed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    levels: [
      { level: 0, key: "developer", isSystem: true },
      { level: 1, key: "leadership", isSystem: true },
      { level: 2, key: "departmentHead", isSystem: true },
      { level: 3, key: "member", isSystem: true },
    ],
    permissionFlags: PERMISSION_FLAG_KEYS,
    departments: CORE_DEPARTMENTS,
    organization: {
      kinds: [
        { key: "governing", labelAr: "الهيئات القيادية والرقابية" }, // i18n-ignore
        { key: "executive", labelAr: "المكاتب التنفيذية" }, // i18n-ignore
      ],
      positions: UNIT_POSITIONS,
      permissionKeys: UNIT_PERMISSION_KEYS,
      permissionLabels: UNIT_PERMISSION_LABELS,
      auditUnitCode: AUDIT_UNIT_CODE,
      units: ORG_UNITS_SEED.map((u) => ({
        id: u.id,
        code: u.code,
        kind: u.kind,
        nameAr: u.nameAr,
        nameNl: u.nameNl,
        nameEn: u.nameEn,
        descriptionAr: u.descriptionAr,
        subCommittees: u.subCommittees,
        departmentId: u.departmentId,
        displayOrder: u.displayOrder,
      })),
    },
    myAssignments: access.entries.map((e) => ({
      unitId: e.unitId,
      unitCode: e.unitCode,
      unitNameAr: e.unitNameAr,
      position: e.position,
      title: e.title,
      permissions: e.permissions,
      isHead: e.isHead,
    })),
  });
}

export async function POST() {
  return NextResponse.json(
    { error: "Legacy custom roles replaced by roleLevel (0..3) and 6 permission flags on /api/users/[id]/permissions" },
    { status: 410 }
  );
}

export async function PUT() {
  return POST();
}

export async function DELETE() {
  return POST();
}
