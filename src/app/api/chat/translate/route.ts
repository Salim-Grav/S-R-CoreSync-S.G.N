import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { translateContent } from "@/lib/ai/text";
import { buildQuotaBlockedResponse, consumeServiceQuota } from "@/lib/service-quota";

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { text, to, from: fromLang } = await req.json();
    if (!text?.trim() || !to) {
      return NextResponse.json({ error: "text and to are required" }, { status: 400 });
    }

    const quotaRes = await consumeServiceQuota(user.id, "translate");
    if (!quotaRes.ok) {
      if (!quotaRes.quota) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      return buildQuotaBlockedResponse(quotaRes.quota, req);
    }

    const from = fromLang || "ar";
    const translated = await translateContent(text, from, to);
    return NextResponse.json({ translated, from, to, quota: quotaRes.quota });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
