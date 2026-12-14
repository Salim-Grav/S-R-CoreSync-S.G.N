import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { endpointLimiters } from "@/lib/endpoint-limits";
import { clientKey, tooManyShared } from "@/lib/request-guard";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // S-03: حدّ ١٢٠ طلبًا/دقيقة/IP لمنع كشط الملفات العامة
  const limited = await tooManyShared(endpointLimiters.publicUserRead, clientKey(req));
  if (limited) return limited;

  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      image: true,
      bio: true,
      location: true,
      website: true,
      role: true,
      _count: { select: { posts: true } },
      posts: {
        where: { published: true },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true, slug: true, createdAt: true, category: true }
      },
      members: {
        select: {
          id: true,
          status: true,
          createdAt: true,
          showInPublicProfile: true
        }
      }
    },
  });

  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // User.members is a 1-to-1 relation (Member | null), not an array
  const member = user.members ?? null;

  return NextResponse.json({ ...user, member });
}
