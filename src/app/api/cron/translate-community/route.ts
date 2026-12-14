import { NextRequest, NextResponse } from "next/server";
import { backfillCommunityTranslations } from "@/lib/sync/community-translations";
import { safeEqualStrings } from "@/lib/secure-secret";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * دفعة من ترجمات أخبار الجالية إلى /en و/nl (أرشيف قديم أُنشئ قبل تفعيل
 * الترجمة على المصادر). تُستدعى من مهمة GitHub المجدولة بـCRON_SECRET.
 *
 * الدالة مقصورة على دفعة صغيرة داخل مهلة Vercel (٦٠ث) وتتوقّف بنظافة عند
 * نفاد حصة المزوّد؛ التشغيل التالي يستأنف من حيث توقّف.
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("x-cron-secret");
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const provided = [header, bearer].filter((s): s is string => !!s);
  const isAuthorized = !!secret && provided.some((p) => safeEqualStrings(p, secret));
  if (!isAuthorized) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { limit?: number; timeBudgetMs?: number } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }
  const limit = Number.isFinite(body.limit) ? Math.min(Math.max(1, Number(body.limit)), 20) : 4;
  const timeBudgetMs = Number.isFinite(body.timeBudgetMs)
    ? Math.min(Math.max(5_000, Number(body.timeBudgetMs)), 45_000)
    : 40_000;

  try {
    const result = await backfillCommunityTranslations({
      limit,
      timeBudgetMs,
      perArticleBudgetMs: 15_000,
      // دالة سحابية: لا ننام لانتظار الحصة — نتوقّف ونكمل في التشغيل التالي.
      quotaWaitMs: 0,
    });
    return NextResponse.json({
      status: result.quotaExhausted ? "quota" : "ok",
      ...result,
      titles: result.titles.slice(0, 10),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "translation batch failed",
        detail: String((error as Error)?.message || error).slice(0, 200),
      },
      { status: 500 }
    );
  }
}

export const GET = handle;
export const POST = handle;
