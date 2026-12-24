import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { generateText } from "@/lib/ai/provider";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";

// حماية من الإساءة: تحسين/ترجمة النصوص عبر موديل لغوي
const polishLimiter = createSharedRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
  name: "gemini-polish-text",
  failClosed: false,
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await tooManyShared(polishLimiter, session.user.id);
  if (limited) return limited;

  try {
    const { text, action } = await req.json();
    if (!text || typeof text !== "string") {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }
    let systemPrompt: string;
    if (action === "polish") {
      systemPrompt =
        "أنت خبير موارد بشرية محترف. مهمتك هي إعادة صياغة النص الذي يصف خبرات عمل شخص ما. اجعل النص يبدو احترافياً جداً، رسمياً، وواضحاً باللغة العربية، ليكون مناسباً لطلب انضمام لمنظمة رسمية. صحح الأخطاء الإملائية والنحوية. أعد النص المُنقح فقط بدون أي مقدمات أو علامات تنصيص إضافية.";
    } else if (action === "transliterate") {
      systemPrompt =
        "You are an expert translator specializing in Dutch naming conventions. Your ONLY task is to transliterate the provided Arabic full name into standard, readable Dutch spelling (e.g., 'محمد سلوم' -> 'Mohammed Salloum'). DO NOT provide any extra text, markdown, or explanation. Only return the transliterated name.";
    } else {
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
    const result = await generateText(text, systemPrompt);
    return NextResponse.json({ result });
  } catch (e: unknown) {
    logger.error("API/gemini/polish-text", "AI polish-text error:", e);
    const msg = e instanceof Error ? e.message.slice(0, 140) : "unknown error";
    return NextResponse.json({ error: `AI processing failed (${msg})` }, { status: 500 });
  }
}
