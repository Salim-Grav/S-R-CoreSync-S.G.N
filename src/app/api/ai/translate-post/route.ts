import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { titleAr, excerptAr } = await req.json();

    if (!titleAr || !excerptAr) {
      return NextResponse.json(
        { error: "يرجى إدخال العنوان والنص بالعربية" }, // i18n-ignore
        { status: 400 }
      );
    }

    const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
    const apiUrl =
      process.env.AI_API_URL || "https://api.openai.com/v1/chat/completions";
    const model = process.env.AI_MODEL || "gpt-4o-mini";

    const prompt = `Translate this Arabic news title and short excerpt into natural Dutch (nl) and English (en).
Return ONLY valid JSON: { "titleNl": "", "excerptNl": "", "titleEn": "", "excerptEn": "" }
Title: ${titleAr}
Excerpt: ${excerptAr}`;

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "مفتاح الذكاء الاصطناعي غير مضبوط. أضف AI_API_KEY في متغيرات البيئة على Coolify.", // i18n-ignore
        },
        { status: 503 }
      );
    }

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a professional news translator. Output strictly valid JSON only.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json(
        { error: "فشل الاتصال بمزود الترجمة", detail }, // i18n-ignore
        { status: 502 }
      );
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content?.trim() || "";
    const jsonText = raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    const translated = JSON.parse(jsonText);

    return NextResponse.json({
      titleNl: translated.titleNl || "",
      excerptNl: translated.excerptNl || "",
      titleEn: translated.titleEn || "",
      excerptEn: translated.excerptEn || "",
    });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء معالجة الترجمة" }, // i18n-ignore
      { status: 500 }
    );
  }
}
