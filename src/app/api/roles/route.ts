import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { CORE_DEPARTMENTS, PERMISSION_FLAG_KEYS } from "@/lib/organization";

export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || (!ctx.isSystemOwner && ctx.roleLevel > 2)) {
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
