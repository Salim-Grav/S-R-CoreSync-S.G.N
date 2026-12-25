import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as { role?: string } | undefined)?.role?.toLowerCase();
    if (!session?.user || !["admin", "owner", "superadmin"].includes(role || "")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [notifications, ndaSignatures, recentMembers] = await Promise.all([
      prisma.notification.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true, message: true, link: true, createdAt: true },
      }),
      prisma.ndaSignature.findMany({
        orderBy: { signedAt: "desc" },
        take: 5,
        select: { id: true, fullName: true, email: true, signedAt: true },
      }),
      prisma.member.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, nameAr: true, status: true, createdAt: true },
      }),
    ]);

    return NextResponse.json({
      notifications,
      ndaSignatures,
      recentMembers,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load activity feed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
