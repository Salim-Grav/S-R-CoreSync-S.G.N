import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";
import { logger } from "@/lib/logger";

function tReq(_req: Request, key: string) {
  return getApiMessage("ar", key);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
      return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.unauthorized") }, { status: session?.user ? 403 : 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const { status } = body;

    if (!status || !["pending", "approved", "rejected"].includes(status)) {
      return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.invalidStatus") }, { status: 400 });
    }

    const doc = await prisma.memberDocument.update({
      where: { id },
      data: { status },
    });

    return NextResponse.json({ document: doc });
  } catch (err: unknown) {
    logger.error("API/admin/vault/[id]", "PATCH error:", err);
    return NextResponse.json({ error: tReq(new Request("http://localhost"), "api.internalError") }, { status: 500 });
  }
}
