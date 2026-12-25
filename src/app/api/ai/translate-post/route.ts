import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { titleAr, excerptAr } = await req.json();

  if (!titleAr || !excerptAr) {
    return NextResponse.json(
      { error: "يرجى إدخال العنوان والنص بالعربية" },
      { status: 400 }
    );
  }

  // استدعاء مزود الذكاء الاصطناعي (OpenAI / Gemini) لترجمة النص بجودة تحريرية
  const prompt = `Translate this Arabic news title and short excerpt into natural Dutch (nl) and English (en).
Return ONLY valid JSON: { "titleNl": "", "excerptNl": "", "titleEn": "", "excerptEn": "" }
Title: ${titleAr}
Excerpt: ${excerptAr}`;

  return NextResponse.json({
    promptReady: true,
    note: "اربط هذا المسار بمفتاح AI_API_KEY لترجمة الحقول مباشرة إلى المحرر.",
    input: { titleAr, excerptAr, prompt },
  });
}
