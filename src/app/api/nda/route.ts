import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fullName, email } = await req.json();
    if (!fullName || !email) {
      return NextResponse.json(
        { error: "Full name and email are required" },
        { status: 400 }
      );
    }

    const userId = (session.user as { id?: string }).id || email;
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;

    const record = await prisma.ndaSignature.upsert({
      where: { userId },
      update: { fullName, email, ipAddress, signedAt: new Date() },
      create: { userId, fullName, email, ipAddress, version: "1.0" },
    });

    return NextResponse.json({ ok: true, signature: record });
  } catch {
    return NextResponse.json(
      { error: "Failed to save NDA signature" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fullName, email } = await req.json();
    if (!fullName || !email) {
      return NextResponse.json(
        { error: "Full name and email are required" },
        { status: 400 }
      );
    }

    const userId = (session.user as { id?: string }).id || email;
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;

    const record = await prisma.ndaSignature.upsert({
      where: { userId },
      update: { fullName, email, ipAddress, signedAt: new Date() },
      create: { userId, fullName, email, ipAddress, version: "1.0" },
    });

    return NextResponse.json({ ok: true, signature: record });
  } catch {
    return NextResponse.json(
      { error: "Failed to save NDA signature" },
      { status: 500 }
    );
  }
}

