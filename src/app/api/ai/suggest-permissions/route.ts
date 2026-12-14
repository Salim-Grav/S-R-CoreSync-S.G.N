import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { PERMISSION_FLAG_KEYS } from "@/lib/org-rbac";
import { generateText } from "@/lib/ai/provider";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// حدّ استهلاك الذكاء الاصطناعي لكل مستخدم
const permLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 60_000, name: "ai-suggest-permissions", failClosed: true });

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canManageDepartmentMembers) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await tooManyShared(permLimiter, ctx.id);
  if (limited) return limited;

  try {
    const { name, description } = await req.json();
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const systemPrompt = `You are a system security architect for SGN (Syrian community in the Netherlands).
Analyze the following organizational sub-role title and description, and suggest the appropriate roleLevel (1=Leadership, 2=Department Head, 3=Member/Volunteer) and which of the 7 permission flags should be enabled.
Output strictly as JSON:
{
  "roleLevel": 2,
  "flags": {
    "canManageDepartmentMembers": false,
    "canCreateWorkPlans": true,
    "canAssignTasks": true,
    "canWriteContent": false,
    "canApprovePublish": false,
    "canViewReports": true,
    "canManageMembershipCards": false
  },
  "reasonAr": "تفسير موجز بالعربية لسبب اختيار المستوى والصلاحيات"
}

Available flags: ${JSON.stringify(PERMISSION_FLAG_KEYS)}`;

    const userPrompt = `Sub-role / Title: "${name}"\nDescription: "${description || "No description provided."}"`;

    const aiResponse = await generateText(
      userPrompt,
      systemPrompt,
      { responseFormat: "json" }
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

    return NextResponse.json(parsed);
  } catch (e: unknown) {
    logger.error("API/ai/suggest-permissions", "AI permission suggestion error:", e);
    return NextResponse.json({ error: "Failed to suggest permissions" }, { status: 500 });
  }
}
