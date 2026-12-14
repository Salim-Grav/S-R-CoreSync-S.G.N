import { NextResponse } from "next/server";
import { analyzeDocument } from "@/lib/ai/chat";
import { getApiMessage } from "@/lib/api-messages";
import { getSessionUser } from "@/lib/mobile-auth";
import { logger } from "@/lib/logger";
import { buildQuotaBlockedResponse, consumeServiceQuota } from "@/lib/service-quota";
import { guardFeatureApi } from "@/lib/feature-flags";

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const flagBlock = await guardFeatureApi("brief_scanner");
  if (flagBlock) return flagBlock;

  try {
    const { imageUrl, locale } = await req.json();
    if (!imageUrl) {
      return NextResponse.json({ error: "imageUrl is required" }, { status: 400 });
    }

    const quotaRes = await consumeServiceQuota(user.id, "analyze_letter");
    if (!quotaRes.ok) {
      if (!quotaRes.quota) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      return buildQuotaBlockedResponse(quotaRes.quota, req);
    }

    const userLocale = locale || "ar";
    const analysis = await analyzeDocument(imageUrl, userLocale);

    return NextResponse.json({ analysis, quota: quotaRes.quota });
  } catch (error: any) {
    logger.error("API/chat/analyze-letter", "Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
