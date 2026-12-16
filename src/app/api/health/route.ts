import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeEqualStrings } from "@/lib/secure-secret";
import { resolveFacebookPageToken } from "@/lib/facebook-token";
import { getSharedRedis, isRedisConfigured } from "@/lib/redis";

export const dynamic = "force-dynamic";

// صحة النظام تُقرأ بعد كل نشر — لا كاش حتى لا تظهر حالة قديمة.
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

interface HealthCheckResponse {
  status: "ok" | "degraded" | "error";
  timestamp: string;
  uptime: number;
  checks: {
    database: {
      status: "ok" | "error";
      responseTime: number;
      error?: string;
    };
    redis?: {
      status: "ok" | "error";
      responseTime: number;
      error?: string;
    };
    /**
     * حالة توكن فيسبوك — يُفحص فقط عند `?sources=true` لتفادي نداء خارجي بكل فحص.
     * السبب: توكن منتهٍ كان يوقف المزامنة بصمت لأشهر.
     */
    facebook?: {
      status: "ok" | "expiring" | "error";
      expiresAt?: string | null;
      daysLeft?: number | null;
      error?: string;
    };
    api: {
      status: "ok";
      version: string;
    };
  };
  /**
   * جاهزية الميزات الاختيارية — قيم منطقية فقط بلا أي أسرار.
   * السبب: غياب JINA/QDRANT كان يُسقط البحث الدلالي إلى البحث بالكلمات المفتاحية بصمت.
   */
  features: {
    rag: boolean;
  };
  /**
   * مخزن حدود المعدل الفعلي (S-03):
   * - "redis": Upstash مضبوط ومتصل ⇒ العدّادات مشتركة بين كل نسخ Serverless (حدود fail-closed تعمل حقًا).
   * - "memory": لا Redis أو تعذّر الاتصال ⇒ عدّاد محلي لكل نسخة (حدود أقل صرامة عبر النسخ).
   */
  rateLimit: {
    store: "redis" | "memory";
    configured: boolean;
  };
}

const startTime = Date.now();

/**
 * Health check endpoint
 * GET /api/health
 * 
 * Returns system health status including:
 * - Database connectivity
 * - Redis connectivity (if configured)
 * - API version
 * - Response times
 */
export async function GET(request: NextRequest) {
  // 🔒 الرسائل الداخلية (استثناءات قاعدة البيانات/Redis) لا تُعاد للعامة.
  // كانت تُرجع نص الخطأ كما هو → كشف بنية القاعدة وسلوك الخدمات الداخلية.
  // يراها فقط من يحمل CRON_SECRET (X-Cron-Secret أو ?secret=) أو SGN_ADMIN_SECRET.
  const providedSecret =
    request.headers.get("x-cron-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    request.nextUrl.searchParams.get("secret") ||
    "";
  const knownSecrets = [process.env.CRON_SECRET, process.env.SGN_ADMIN_SECRET].filter(
    (s): s is string => !!s && s.length > 0
  );
  // المقارنة بتغيير التوقيت (timingSafeEqual) حتى لا يتسرب سرّ كتلة من بيانات الحالة.
  const canSeeDetails =
    providedSecret.length > 0 &&
    knownSecrets.some((s) => safeEqualStrings(providedSecret, s));

  const checks: HealthCheckResponse["checks"] = {
    database: {
      status: "error",
      responseTime: 0,
    },
    api: {
      status: "ok",
      version: "1.0.0",
    },
  };

  let overallStatus: "ok" | "degraded" | "error" = "ok";
  let rateLimitStore: "redis" | "memory" = "memory";

  // Check database connectivity
  const dbStart = Date.now();
  try {
    await prisma.user.count({ take: 1 });
    checks.database.status = "ok";
    checks.database.responseTime = Date.now() - dbStart;
  } catch (error) {
    checks.database.status = "error";
    checks.database.responseTime = Date.now() - dbStart;
    // نص الخطأ التفصيلي للمصرّح لهم فقط.
    if (canSeeDetails) {
      checks.database.error = error instanceof Error ? error.message : "Unknown error";
    }
    overallStatus = "error";
  }

  // Check Redis connectivity (REDIS_URL / UPSTASH_REDIS_REST_URL — عبر @/lib/redis الموحّد)
  const redisConfigured = isRedisConfigured();
  if (redisConfigured) {
    const redisStart = Date.now();
    try {
      const redis = getSharedRedis();
      if (!redis) throw new Error("Redis client is not available");
      await redis.ping();
      checks.redis = {
        status: "ok",
        responseTime: Date.now() - redisStart,
      };
      rateLimitStore = "redis";
    } catch (error) {
      checks.redis = {
        status: "error",
        responseTime: Date.now() - redisStart,
        ...(canSeeDetails
          ? { error: error instanceof Error ? error.message : "Unknown error" }
          : {}),
      };
      overallStatus = "degraded";
    }
  } else if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    // Redis مطلوب في الإنتاج: غيابه لا يُخفى كحالة «ok» لأن الحدّ يصبح لكل نسخة وحدها.
    checks.redis = {
      status: "error",
      responseTime: 0,
      ...(canSeeDetails
        ? { error: "Redis is required in production. Set REDIS_URL and REDIS_TOKEN (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN)." }
        : {}),
    };
    overallStatus = overallStatus === "error" ? "error" : "degraded";
  }

  // فحص توكن فيسبوك عند الطلب فقط (`?sources=true`)
  const wantsSources = request.nextUrl.searchParams.get("sources") === "true";
  const fbToken = wantsSources ? await resolveFacebookPageToken() : "";
  if (wantsSources && fbToken) {
    const token = fbToken;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);

      // `debug_token` يقبل التوكن نفسه كـ access_token. وإن كان التوكن تابعاً
      // لتطبيق آخر غير تطبيق الدخول، نجرّب توكن التطبيق (`app_id|app_secret`) كبديل.
      const debugUrl = (accessToken: string) =>
        `https://graph.facebook.com/v19.0/debug_token?input_token=${encodeURIComponent(token)}` +
        `&access_token=${encodeURIComponent(accessToken)}`;

      let json: {
        data?: { is_valid?: boolean; expires_at?: number; scopes?: string[] };
        error?: { message?: string };
      } = {};
      // نحتفظ بأول خطأ (من التوكن نفسه): بديل تطبيق الدخول قد يُرجِع رسالة
      // «App_id mismatch» المضلّلة فتخفي السبب الحقيقي مثل انتهاء الجلسة (190).
      let firstError: string | undefined;
      for (const accessToken of [token, `${process.env.FACEBOOK_CLIENT_ID}|${process.env.FACEBOOK_CLIENT_SECRET}`]) {
        const res = await fetch(debugUrl(accessToken), { signal: controller.signal, cache: "no-store" });
        json = await res.json();
        if (json.data) break;
        if (json.error?.message && !firstError) firstError = json.error.message;
      }
      clearTimeout(timer);
      const data = json.data;
      if (!data?.is_valid) {
        checks.facebook = {
          status: "error",
          ...(canSeeDetails
            ? { error: firstError || json.error?.message || "Facebook token is not valid" }
            : {}),
        };
        overallStatus = "degraded";
      } else {
        const expiresAt = data.expires_at ?? 0;
        const daysLeft =
          expiresAt === 0 ? null : Math.floor((expiresAt * 1000 - Date.now()) / 86_400_000);
        checks.facebook = {
          status: daysLeft !== null && daysLeft <= 7 ? "expiring" : "ok",
          expiresAt: expiresAt === 0 ? null : new Date(expiresAt * 1000).toISOString(),
          daysLeft,
        };
        if (daysLeft !== null && daysLeft <= 7) overallStatus = "degraded";
      }
    } catch (error) {
      checks.facebook = {
        status: "error",
        ...(canSeeDetails
          ? { error: error instanceof Error ? error.message : "Unknown error" }
          : {}),
      };
      overallStatus = "degraded";
    }
  }

  const response: HealthCheckResponse = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks,
    features: {
      rag: Boolean(process.env.JINA_API_KEY && process.env.QDRANT_URL && process.env.QDRANT_API_KEY),
    },
    rateLimit: {
      store: rateLimitStore,
      configured: redisConfigured,
    },
  };
  const statusCode = overallStatus === "error" ? 503 : 200;

  return NextResponse.json(response, { status: statusCode, headers: NO_STORE });
}

/**
 * Health check with detailed metrics
 * GET /api/health?details=true
 */
export async function HEAD(request: NextRequest) {
  try {
    await prisma.user.count({ take: 1 });
    return new NextResponse(null, { status: 200, headers: NO_STORE });
  } catch {
    return new NextResponse(null, { status: 503, headers: NO_STORE });
  }
}
