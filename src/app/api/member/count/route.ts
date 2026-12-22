import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";

export async function GET(req: Request) {
    const user = await getSessionUser(req);
    if (!user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pendingCount = await prisma.member.count({
        where: { status: "pending" },
    });

    return NextResponse.json({ pendingCount });
}
