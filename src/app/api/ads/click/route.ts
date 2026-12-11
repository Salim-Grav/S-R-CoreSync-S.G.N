import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";

// 🔐 حماية من تضخيم عدّاد النقرات على الإعلانات بطلبات آلية
const clickLimiter = createSharedRateLimiter({ maxRequests: 60, windowMs: 60_000, name: "ads-click" });

export async function POST(req: Request) {
  const limited = await tooManyShared(clickLimiter, clientKey(req));
  if (limited) return limited;

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  prisma.ad.update({ where: { id }, data: { clicks: { increment: 1 } } }).catch(() => {});
  return NextResponse.json({ success: true });
}
