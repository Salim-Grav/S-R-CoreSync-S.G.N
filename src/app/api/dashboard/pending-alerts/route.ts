import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.email) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // التحقق من صلاحيات الإدارة (يمكن تعديل هذا المنطق حسب الحاجة)
        const user = await prisma.user.findUnique({
            where: { email: session.user.email },
            select: { role: true },
        });

        if (!user || (user.role !== "admin" && user.role !== "moderator")) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const [pendingMembers, pendingVolunteers] = await Promise.all([
            prisma.member.findMany({
                where: { status: "pending" },
                orderBy: { createdAt: "desc" },
                take: 5,
                select: { id: true, nameAr: true, createdAt: true },
            }),
            prisma.volunteerRequest.findMany({
                where: { status: "PENDING_TECH" }, // أو PENDING_BOARD حسب سير العمل
                orderBy: { createdAt: "desc" },
                take: 5,
                select: { id: true, nameAr: true, createdAt: true },
            }),
        ]);

        const pendingMembersCount = await prisma.member.count({ where: { status: "pending" } });
        const pendingVolunteersCount = await prisma.volunteerRequest.count({ where: { status: "PENDING_TECH" } });

        return NextResponse.json({
            pendingMembersCount,
            pendingMembers,
            pendingVolunteersCount,
            pendingVolunteers,
        });
    } catch (error) {
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

