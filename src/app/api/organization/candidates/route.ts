import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getUserUnitAccess, isOrganizationManager } from "@/lib/org-structure";
import { shouldHideUserAccount } from "@/lib/rbac-roles";

/**
 * GET /api/organization/candidates?type=user|member|volunteer&q=
 * قائمة موحّدة لمن يمكن تعيينهم: مستخدمو النظام، الأعضاء والمتقدمون (Member)، والمتطوعون (Volunteer).
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await getUserUnitAccess(ctx.id);
  const canPick =
    isOrganizationManager(ctx) || access.entries.some((e) => e.permissions.canManageUnitMembers);
  if (!canPick) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type")?.trim();
  const q = searchParams.get("q")?.trim() || "";
  const take = Math.min(Number(searchParams.get("limit")) || 20, 50);

  type Candidate = {
    targetType: "user" | "member" | "volunteer";
    targetId: string;
    name: string;
    email: string | null;
    phone: string | null;
    status: string | null;
    subtitle: string | null;
    linkedUserId: string | null;
  };

  const candidates: Candidate[] = [];

  try {
    if (!type || type === "user") {
      const users = await prisma.user.findMany({
        where: q
          ? {
            OR: [
              { name: { contains: q } },
              { email: { contains: q } },
              { subRoleTitle: { contains: q } },
            ],
          }
          : undefined,
        orderBy: { createdAt: "desc" },
        take,
        select: { id: true, name: true, email: true, phone: true, status: true, subRoleTitle: true },
      });
      for (const u of users) {
        if (shouldHideUserAccount(u.email)) continue;
        candidates.push({
          targetType: "user",
          targetId: u.id,
          name: u.name || u.email || u.id,
          email: u.email ?? null,
          phone: u.phone ?? null,
          status: u.status ?? null,
          subtitle: u.subRoleTitle ?? null,
          linkedUserId: u.id,
        });
      }
    }
  } catch { /* مصدر غير متاح مؤقتًا */ }

  try {
    if (!type || type === "member") {
      const members = await prisma.member.findMany({
        where: q
          ? {
            OR: [
              { nameAr: { contains: q } },
              { nameNl: { contains: q } },
              { email: { contains: q } },
              { whatsapp: { contains: q } },
            ],
          }
          : undefined,
        orderBy: { createdAt: "desc" },
        take,
        select: { id: true, nameAr: true, nameNl: true, email: true, whatsapp: true, status: true, userId: true },
      });
      for (const m of members) {
        candidates.push({
          targetType: "member",
          targetId: m.id,
          name: m.nameAr || m.nameNl || m.email || m.id,
          email: m.email ?? null,
          phone: m.whatsapp ?? null,
          status: m.status ?? null,
          subtitle: null,
          linkedUserId: m.userId ?? null,
        });
      }
    }
  } catch { /* ignore */ }

  try {
    if (!type || type === "volunteer") {
      const volunteers = await prisma.volunteer.findMany({
        where: q
          ? {
            OR: [
              { name: { contains: q } },
              { email: { contains: q } },
              { phone: { contains: q } },
              { skills: { contains: q } },
            ],
          }
          : undefined,
        orderBy: { createdAt: "desc" },
        take,
        select: { id: true, name: true, email: true, phone: true, status: true, skills: true },
      });
      for (const v of volunteers) {
        candidates.push({
          targetType: "volunteer",
          targetId: v.id,
          name: v.name || v.email || v.id,
          email: v.email ?? null,
          phone: v.phone ?? null,
          status: v.status ?? null,
          subtitle: v.skills ?? null,
          linkedUserId: null,
        });
      }
    }
  } catch { /* ignore */ }

  return NextResponse.json({ candidates });
}
