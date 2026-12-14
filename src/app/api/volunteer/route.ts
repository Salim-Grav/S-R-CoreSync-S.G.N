import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireAuthorize } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { endpointLimiters } from "@/lib/endpoint-limits";
import { clientKey, tooManyShared } from "@/lib/request-guard";

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key, vars);
}

export async function POST(req: Request) {
  // 🔐 حدّ مشترك لكل IP: ٥ طلبات كل ١٠ دقائق (fail-closed عند تعطل Redis)
  const limited = await tooManyShared(endpointLimiters.volunteer, clientKey(req));
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const { name, email, phone, skills, availability, message } = (body || {}) as Record<string, unknown>;
    if (!name || typeof name !== "string" || !email || typeof email !== "string")
      return NextResponse.json({ error: t(req, 'api.nameEmailRequired') }, { status: 400 });

    // حدّ يومي لكل بريد: ٣ طلبات يوميًا حتى لا يُغرق بريد واحد صندوق المشرفين
    const emailLimited = await tooManyShared(endpointLimiters.volunteerEmail, email.trim().toLowerCase());
    if (emailLimited) return emailLimited;

    const volunteer = await prisma.volunteer.create({
      data: {
        name: name.trim(),
        email: email.trim(),
        phone: typeof phone === "string" ? phone : undefined,
        skills: typeof skills === "string" ? skills : undefined,
        availability: typeof availability === "string" ? availability : undefined,
        message: typeof message === "string" ? message : undefined,
      },
    });

    const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { id: true } });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a: { id: string }) => ({
          userId: a.id,
          title: t(req, "api.newVolunteerApplication"),
          message: t(req, "api.newVolunteerApplicationBy", { name: name.trim() }),
          link: "/dashboard/v2/volunteers",
        })),
      });
    }

    return NextResponse.json({ message: t(req, 'api.volunteerRegistered'), id: volunteer.id });
  } catch {
    return NextResponse.json({ error: t(req, 'api.genericError') }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "volunteers.view")))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
    const offset = Number(searchParams.get("offset")) || 0;
    const search = searchParams.get("search");
    const status = searchParams.get("status");

    const where: any = {};
    if (status && ["new", "contacted", "approved", "rejected"].includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
        { skills: { contains: search } },
      ];
    }

    const [volunteers, total] = await Promise.all([
      prisma.volunteer.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, skip: offset }),
      prisma.volunteer.count({ where }),
    ]);

    return NextResponse.json({ volunteers, total, limit, offset });
  } catch {
    return NextResponse.json({ volunteers: [], total: 0, limit: 50, offset: 0 }, { status: 500 });
  }
}
