import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { generateChat } from "@/lib/ai/provider";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";
import { isAdmin } from "@/lib/auth-helpers";
import { getApiMessage } from "@/lib/api-messages";

// حدّ استهلاك الذكاء الاصطناعي لكل مستخدم
const briefingLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 60_000, name: "ai-briefing", failClosed: true });

function tReq(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key);
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: tReq(req, 'api.unauthorized') }, { status: 401 });
  if (!session.user || !isAdmin(session.user.role, session.user.roleLevel)) return NextResponse.json({ error: tReq(req, 'api.forbidden') }, { status: 403 });

  const limited = await tooManyShared(briefingLimiter, String(session.user?.id || "anon"));
  if (limited) return limited;

  try {
    const { searchParams } = new URL(req.url);
    const locale = searchParams.get("locale") || "ar";

    // Gather core metrics for AI context
    const now = new Date();
    const days7 = new Date(now.getTime() - 7 * 86400000);
    const days30 = new Date(now.getTime() - 30 * 86400000);

    const dbQueryStart = Date.now();
    const [
      totalMembers,
      pendingMembers,
      newMembers7d,
      totalPosts,
      totalViews,
      totalMessages,
      unreadMessages,
      volunteersCount,
      eventsCount,
      provincesRaw,
    ] = await Promise.all([
      prisma.member.count(),
      prisma.member.count({ where: { status: "pending" } }),
      prisma.member.count({ where: { createdAt: { gte: days7 } } }),
      prisma.post.count({ where: { published: true } }),
      prisma.post.aggregate({ _sum: { views: true } }),
      prisma.contact.count(),
      prisma.contact.count({ where: { status: "new" } }).catch(() => 0),
      prisma.volunteer.count(),
      prisma.event.count(),
      prisma.member.groupBy({
        by: ["nlProvincie"],
        _count: true,
        orderBy: { _count: { nlProvincie: "desc" } },
        take: 6,
      }),
    ]);
    const dbLatencyMs = Date.now() - dbQueryStart;

    // Latest synced post is the only honest signal for "last sync".
    const latestSyncedPost = await prisma.post.findFirst({
      where: { source: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const lastSync = latestSyncedPost?.createdAt.toISOString() ?? null;
    const syncStatus = lastSync && now.getTime() - new Date(lastSync).getTime() < 24 * 3600_000
      ? "active"
      : "idle";

    // لا نُنتج مؤشر حيوية مقدّراً — الملخص يعتمد على الأرقام المعدودة فعلياً فقط.

    const provincesData = provincesRaw.map((p) => ({
      name: p.nlProvincie || "غير محدد",
      count: p._count,
    }));

    // AI Briefing synthesis
    let executiveSummary = "";
    try {
      const prompt = `أنت المستشار التنفيذي الذكي للجالية السورية في هولندا (SGN).
لديك البيانات التالية اليوم:
- إجمالي الأعضاء: ${totalMembers} (منهم ${newMembers7d} مسجلين خلال آخر 7 أيام، و ${pendingMembers} بانتظار المراجعة).
- إجمالي المشاهدات: ${totalViews._sum.views || 0}.
- الرسائل والاستفسارات: ${totalMessages} (غير مقروء: ${unreadMessages}).
- الكوادر والمتطوعين: ${volunteersCount}.
- الفعاليات: ${eventsCount}.

قم بصياغة ملخص تنفيذي موجز (3 جمل ذكية ومحفزة) لإدارة الجالية، مع التركيز على نمو الجالية ونشاطها، واقتراح أولوية واحدة لليوم.
اللغة المطلوبة: ${locale === "nl" ? "Nederlands" : locale === "en" ? "English" : "عربية فصحى راقية وموجزة"}.
بدون مقدمات وبدون علامات نجمية زائدة.`;

      executiveSummary = await generateChat(
        [{ role: "user", content: prompt }],
        "أنت مساعد إداري تنفيذي ذكي وموجز لمنصة الجالية السورية في هولندا."
      );
    } catch (e) {
      // Fallback smart text if AI provider is cold/offline
      if (locale === "nl") {
        executiveSummary = `De Syrische Gemeenschap in Nederland telt ${totalMembers} leden, waarvan ${newMembers7d} zich deze week aanmeldden. Er wachten ${pendingMembers} aanvragen op goedkeuring. Topprioriteit vandaag: de openstaande aanmeldingen afhandelen.`;
      } else if (locale === "en") {
        executiveSummary = `The Syrian Community in the Netherlands has ${totalMembers} members, including ${newMembers7d} new signups this week. ${pendingMembers} applications are awaiting approval. Top priority today: processing pending member verifications.`;
      } else {
        executiveSummary = `تسجّل منصة الجالية السورية في هولندا ${totalMembers} عضواً، منهم ${newMembers7d} انتساباً جديداً خلال هذا الأسبوع. يوجد ${pendingMembers} طلباً بانتظار الاعتماد. الأولوية اليوم هي مراجعة طلبات الانتساب المعلقة.`;
      }
    }

    const actionItems = [
      {
        id: "verify-members",
        title: locale === "nl" ? "Openstaande aanvragen verifiëren" : locale === "en" ? "Review Pending Members" : "مراجعة واعتماد طلبات الانتساب الجديدة",
        desc: locale === "nl" ? `${pendingMembers} aanvragen wachten op goedkeuring` : locale === "en" ? `${pendingMembers} applications pending approval` : `يوجد ${pendingMembers} طلب بانتظار المراجعة والاعتماد`,
        priority: pendingMembers > 5 ? "high" : "medium",
        href: "/dashboard/v2/members",
      },
      {
        id: "respond-inquiries",
        title: locale === "nl" ? "Vragen van leden beantwoorden" : locale === "en" ? "Community Messages & Inquiries" : "استفسارات ورسائل الجالية",
        desc: locale === "nl" ? "Hoge activiteit rondom verblijf en inburgering" : locale === "en" ? "High engagement regarding residence & inburgering" : "تفاعل ملحوظ حول شؤون الإقامة والاندماج",
        priority: "medium",
        href: "/dashboard/v2/messages",
      },
      {
        id: "new-announcement",
        title: locale === "nl" ? "Officiële mededeling opstellen" : locale === "en" ? "Draft Community Announcement" : "صياغة بيان رسمي عبر AI Studio",
        desc: locale === "nl" ? "Gebruik AI om direct in 3 talen te publiceren" : locale === "en" ? "Use AI Studio to publish across 3 languages" : "صياغة ونشر إعلان ذكي بثلاث لغات بضغطة زر",
        priority: "normal",
        href: "#ai-studio",
      },
    ];

    return NextResponse.json({
      executiveSummary: executiveSummary.trim(),
      actionItems,
      provincesData,
      sentimentScore: null,
      systemHealth: {
        syncStatus,
        tursoLatencyMs: dbLatencyMs,
        aiEngine: process.env.AI_PROVIDER || "auto",
        lastSync,
      },
    });
  } catch (error: any) {
    logger.error("API/dashboard/ai-briefing", error);
    return NextResponse.json({ error: error.message || "Failed to generate briefing" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: tReq(req, 'api.unauthorized') }, { status: 401 });
  if (!session.user || !isAdmin(session.user.role, session.user.roleLevel)) return NextResponse.json({ error: tReq(req, 'api.forbidden') }, { status: 403 });

  try {
    const body = await req.json();
    const { prompt, type = "announcement", targetLocale = "all" } = body;

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const systemPrompt = `أنت الكاتب الصحفي والمستشار الإعلامي الرسمي للجالية السورية في هولندا (SGN).
مهمتك توليد محتوى رسمي راقٍ ومؤثر يخدم أبناء الجالية السورية ومؤسساتها في هولندا.
المحتوى يجب أن يكون مهنياً، إيجابياً، متماسكاً، مع مراعاة المصطلحات القانونية والإدارية الهولندية بدقة.`;

    const userPrompt = `اكتب محتوى من نوع: ${type}
موضوع المحتوى: ${prompt}

المطلوب إخراج النتيجة بتنسيق JSON حصراً بهذا الشكل:
{
  "titleAr": "عنوان رسمي بالعربية",
  "contentAr": "نص المنشور أو البيان بالعربية الفصحى الراقية",
  "titleNl": "Officiële titel in het Nederlands",
  "contentNl": "De tekst in professioneel Nederlands",
  "titleEn": "Official Title in English",
  "contentEn": "The text in professional English"
}`;

    const rawResult = await generateChat(
      [{ role: "user", content: userPrompt }],
      systemPrompt,
      { responseFormat: "json" }
    );

    let parsed;
    try {
      const jsonMatch = rawResult.match(/\{[\s\S]*\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(rawResult);
    } catch {
      parsed = {
        titleAr: "بيان رسمي من الجالية السورية في هولندا",
        contentAr: rawResult,
        titleNl: "Officiële mededeling van de Syrische Gemeenschap",
        contentNl: rawResult,
        titleEn: "Official Statement from the Syrian Community",
        contentEn: rawResult,
      };
    }

    return NextResponse.json({ success: true, result: parsed });
  } catch (error: any) {
    logger.error("API/dashboard/ai-briefing", error);
    return NextResponse.json({ error: error.message || "AI Studio generation failed" }, { status: 500 });
  }
}
