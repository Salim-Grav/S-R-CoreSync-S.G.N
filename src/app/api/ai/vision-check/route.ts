import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireAuthorize } from "@/lib/auth-helpers";
import { generateVisionJson, type VisionProviderName } from "@/lib/ai/vision";

export const maxDuration = 30;

/** مقارنة سرّية آمنة زمنياً — نفس نمط /api/sync. */
function secretMatches(provided: string | null): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// صورة بأبعاد ١×١ — تكفي للتحقق من وصول المزوّد دون استهلاك حصة تُذكر.
const TEST_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";

// فحص نصّي بسيط يكشف سبب الـ 404/503 دون إرسال صورة، مع إخفاء المفتاح من أي رسالة.
// نجرّب أكثر من موديل لأن Google قد يوقف موديلاً أو يشهد ضغطاً مؤقتاً عليه.
async function geminiTextProbe(only?: string | null): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const configured = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const models = only
    ? [only]
    : [...new Set([configured, "gemini-3.8-flash", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-pro", "gemini-2.5-flash-lite"])];
  const results = await Promise.all(models.map(async (model) => {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Say ok" }] }], generationConfig: { maxOutputTokens: 8 } }),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      const raw = String(data?.error?.message ?? "");
      return {
        model,
        status: res.status,
        ok: res.ok,
        error: raw ? raw.replaceAll(key, "[redacted]").slice(0, 200) : undefined,
      };
    } catch {
      return { model, ok: false, error: "fetch_error" };
    }
  }));
  return results;
}

// أسماء الموديلات المتاحة فقط — تُعرض للمشرف عند فشل Gemini، ولا يُعاد المفتاح أبداً.
async function availableGeminiModels(): Promise<string[]> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return [];
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.models ?? [])
      .filter((m: { supportedGenerationMethods?: string[] }) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m: { name?: string }) => String(m.name ?? "").replace(/^models\//, ""))
      .filter(Boolean)
      .slice(0, 30);
  } catch {
    return [];
  }
}

export async function GET(req: Request) {
  const headerSecret = req.headers.get("x-cron-secret");
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(headerSecret) && !secretMatches(bearer)) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || !(await requireAuthorize(session.user.id, "settings.edit"))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  // وضع تشخيص خفيف: يفحص موديلات Gemini فقط دون بقية المزوّدين (يتجنّب مهلة الدوال).
  const probeParams = new URL(req.url).searchParams;
  if (probeParams.has("probe")) {
    const only = probeParams.get("model");
    const [models, probe] = await Promise.all([
      only ? Promise.resolve([]) : availableGeminiModels(),
      geminiTextProbe(only),
    ]);
    return NextResponse.json({ ok: false, models, probe });
  }

  let provider: VisionProviderName | null = null;
  // نُرجع رموز الحالة فقط (http_401 مثلًا) — لا مفاتيح ولا نصوص استجابة قد تحمل بيانات حساسة.
  const attempts: { provider: VisionProviderName; ok: boolean; error?: string }[] = [];
  try {
    await generateVisionJson(
      [
        {
          text: "Return an empty JSON object.",
          inlineData: { mimeType: "image/png", data: TEST_PNG },
        },
      ],
      'Return only the JSON object {"ok": true}.',
      (name, ok, error) => {
        attempts.push({
          provider: name,
          ok,
          error: error && /^(http_\d+|not_configured|empty_response|image_required|unknown)$/.test(error) ? error : undefined,
        });
        if (ok) provider = name;
      },
    );
  } catch {
    const geminiFailed = attempts.some((a) => a.provider === "gemini" && !a.ok);
    const [models, probe] = geminiFailed
      ? await Promise.all([availableGeminiModels(), geminiTextProbe()])
      : [[], null];
    return NextResponse.json({ ok: false, provider: null, attempts, models, probe }, { status: 502 });
  }

  return NextResponse.json({ ok: true, provider, attempts });
}
