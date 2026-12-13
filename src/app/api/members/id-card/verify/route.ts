import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { authorize } from "@/lib/server-permissions";
import { prisma } from "@/lib/db";
import { decryptBuffer } from "@/lib/crypto";
import { generateVisionJson } from "@/lib/ai/vision";
import fs from "fs/promises";
import path from "path";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// حدّ استهلاك موديل الرؤية لكل مستخدم
const verifyLimiter = createSharedRateLimiter({ maxRequests: 15, windowMs: 60_000, name: "id-card-verify", failClosed: true });

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await authorize(session.user.id, "users.view"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await tooManyShared(verifyLimiter, session.user.id);
  if (limited) return limited;

  try {
    const { memberId } = await req.json();
    if (!memberId) {
      return NextResponse.json({ error: "Member ID is required" }, { status: 400 });
    }

    const member = await prisma.member.findUnique({
      where: { id: memberId },
      select: { nameAr: true, nameNl: true, birthYear: true, encryptedIdCard: true }
    });

    if (!member || !member.encryptedIdCard) {
      return NextResponse.json({ error: "ID card not found for this member" }, { status: 404 });
    }

    let encryptedContent = "";

    // Load encrypted data
    if (member.encryptedIdCard.startsWith("/uploads/")) {
      const filePath = path.join(process.cwd(), "public", member.encryptedIdCard);
      encryptedContent = await fs.readFile(filePath, "utf8");
    } else {
      const response = await fetch(member.encryptedIdCard);
      if (!response.ok) {
        return NextResponse.json({ error: "Failed to fetch encrypted ID from storage" }, { status: 500 });
      }
      encryptedContent = await response.text();
    }

    // Decrypt
    const decryptedBuffer = decryptBuffer(encryptedContent);
    const base64Image = decryptedBuffer.toString("base64");

    // Detect file type cleanly for both data: URIs (name=jpg.enc) and paths/URLs
    const dataExtMatch = member.encryptedIdCard.match(/^data:.*name=([a-z0-9]+)\.enc;/i);
    const extension = (dataExtMatch?.[1] || member.encryptedIdCard.split(".").reverse()[1] || "jpeg").toLowerCase();
    const contentType = extension === "pdf" ? "application/pdf" : `image/${extension === "jpg" ? "jpeg" : extension}`;

    if (contentType === "application/pdf") {
      return NextResponse.json({ error: "AI verification only supports image formats, not PDF files directly" }, { status: 400 });
    }

    const systemPrompt = `You are an AI document verification bot for SGN.
Analyze the provided ID card image and extract the Name and Birth Year.
You MUST output your response strictly as a JSON object:
{
  "name": "extracted full name",
  "birthYear": 1990,
  "confidence": "high" | "medium" | "low",
  "readable": true | false
}`;

    const userPrompt = "Analyze this ID card image and extract the full name and birth year of the cardholder.";

    const aiResponse = await generateVisionJson(
      [
        { text: userPrompt },
        { inlineData: { mimeType: contentType, data: base64Image } }
      ],
      systemPrompt,
    );

    let parsed;
    try {
      parsed = JSON.parse(aiResponse);
    } catch {
      const match = aiResponse.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        throw new Error("Failed to parse JSON response from AI");
      }
    }

    // Match analysis
    const matchesName = parsed.name ? (
      member.nameNl.toLowerCase().includes(parsed.name.toLowerCase()) || 
      parsed.name.toLowerCase().includes(member.nameNl.toLowerCase())
    ) : false;

    const matchesBirthYear = parsed.birthYear ? Number(parsed.birthYear) === member.birthYear : false;

    return NextResponse.json({
      extracted: parsed,
      matches: {
        name: matchesName,
        birthYear: matchesBirthYear
      },
      memberInfo: {
        nameNl: member.nameNl,
        birthYear: member.birthYear
      }
    });

  } catch (e: unknown) {
    logger.error("API/members/id-card/verify", "AI ID verification error:", e);
    return NextResponse.json({ error: "AI Verification failed" }, { status: 500 });
  }
}
