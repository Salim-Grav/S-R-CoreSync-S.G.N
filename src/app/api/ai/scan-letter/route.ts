import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/mobile-auth";
import { formatLocalizedDigits } from "@/lib/language-guard";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { tooManyShared } from "@/lib/request-guard";
import { generateVisionJson } from "@/lib/ai/vision";
import { generateText } from "@/lib/ai/provider";
import { logger } from "@/lib/logger";
import { buildQuotaBlockedResponse, consumeServiceQuota } from "@/lib/service-quota";
import { guardFeatureApi } from "@/lib/feature-flags";

// حماية من الإساءة: تحليل الرسائل الرسمية خدمة عامة ومكلفة
const scanLimiter = createSharedRateLimiter({
  maxRequests: 10,
  windowMs: 60_000,
  name: "scan-letter",
  failClosed: true,
});

const MAX_SCAN_BYTES = 6 * 1024 * 1024;
const DATA_URI_RE = /^data:(image\/(?:jpeg|jpg|png|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i;

interface ParsedScanResult {
  sender: string;
  authorityKey: string;
  urgency: "high" | "medium" | "low";
  subject: string;
  deadline: string | null;
  amount: string | null;
  summary: string[];
  actionRequired: string;
  legalTip: string;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function normalizeScanOutput(raw: Record<string, unknown>, locale: string): ParsedScanResult {
  const isAr = locale === "ar";
  const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const formatMaybe = (val: string) => (isAr ? formatLocalizedDigits(val, "ar") : val);

  const rawUrgency = str(raw.urgency, 20).toLowerCase();
  const urgency: "high" | "medium" | "low" =
    rawUrgency === "high" || rawUrgency === "low" ? rawUrgency : "medium";

  const summaryArr = Array.isArray(raw.summary)
    ? raw.summary
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .slice(0, 6)
        .map((s) => formatMaybe(s.trim().slice(0, 350)))
    : [];

  const deadlineRaw = str(raw.deadline, 80);
  const amountRaw = str(raw.amount, 80);

  return {
    sender: str(raw.sender, 180) || "Dutch Official Authority",
    authorityKey: str(raw.authorityKey, 60).toLowerCase() || "general",
    urgency,
    subject: formatMaybe(str(raw.subject, 240)) || (isAr ? "تحليل خطاب رسمي" : "Official Letter Analysis"),
    deadline: deadlineRaw ? formatMaybe(deadlineRaw) : null,
    amount: amountRaw ? formatMaybe(amountRaw) : null,
    summary: summaryArr.length > 0 ? summaryArr : [formatMaybe(str(raw.actionRequired, 350))],
    actionRequired: formatMaybe(str(raw.actionRequired, 500)),
    legalTip: formatMaybe(str(raw.legalTip, 500)),
  };
}

function buildScanPrompt(locale: string): string {
  const langName = locale === "nl" ? "Dutch" : locale === "en" ? "English" : "Arabic";
  return [
    "You are an expert Dutch administrative & legal translator for residents in the Netherlands.",
    "Analyze the provided Dutch official letter (e.g. Belastingdienst, CJIB, IND, Gemeente, UWV, DUO, CAK, SVB).",
    `Write all text fields strictly in ${langName}.`,
    "Respond ONLY with a valid JSON object matching this exact schema:",
    "{",
    '  "sender": "Authority name",',
    '  "authorityKey": "belastingdienst|cjib|ind|gemeente|uwv|duo|cak|svb|general",',
    '  "urgency": "high|medium|low",',
    '  "subject": "Short clear subject",',
    '  "deadline": "DD/MM/YYYY or null if none",',
    '  "amount": "€ 0.00 or null if none",',
    '  "summary": ["Bullet 1", "Bullet 2", "Bullet 3"],',
    '  "actionRequired": "Clear concrete step the recipient must take",',
    '  "legalTip": "Practical legal/administrative tip (e.g. DigiD / bezwaar period)"',
    "}",
  ].join("\n");
}

function getDemoSample(sampleType: string, locale: string) {
  const isAr = locale === "ar";
  const isNl = locale === "nl";

  if (sampleType === "cjib") {
    return {
      success: true,
      sender: isAr ? "مكتب تحصيل الغرامات القضائية (CJIB)" : isNl ? "Centraal Justitieel Incassobureau (CJIB)" : "Central Fine Collection Agency (CJIB)",
      authorityKey: "cjib",
      urgency: "high",
      subject: isAr ? "إشعار بمخالفة مرورية وتحديد مهلة السداد" : isNl ? "Verkeersboete en betalingstermijn" : "Traffic Violation Notice & Payment Deadline",
      deadline: isAr ? formatLocalizedDigits("15/10/2026", "ar") : "15/10/2026",
      amount: isAr ? "€ " + formatLocalizedDigits("56.00", "ar") : "€ 56.00",
      summary: isAr
        ? [
            "تم تسجيل مخالفة تجاوز سرعة بـ ٧ كم/ساعة على طريق بلدي داخل هولندا.",
            "الرسالة موجهة لمالك لوحة السيارة المسجلة في هولندا.",
            "في حال التأخر عن الموعد المحدد، ستتم مضاعفة قيمة المخالفة تلقائياً بمقدار ٥٠٪.",
          ]
        : isNl
        ? [
            "Snelheidsoverschrijding van 7 km/u geregistreerd op een gemeentelijke weg.",
            "Gericht aan de geregistreerde kentekenhouders in Nederland.",
            "Bij te late betaling wordt het boetebedrag automatisch verhoogd met 50%.",
          ]
        : [
            "Speed violation of 7 km/h recorded on a local road in the Netherlands.",
            "Addressed to the registered vehicle plate holder.",
            "If payment is late, the fine increases automatically by 50%.",
          ],
      actionRequired: isAr
        ? "الدفع فوراً عبر كود iDEAL المرفق في الرسالة أو عبر الموقع الرسمي cjib.nl باستخدام رقم المخالفة قبل انقضاء المهلة."
        : isNl
        ? "Betaal direct via de bijgevoegde iDEAL QR-code of via cjib.nl met het beschikkingsnummer vóór de vervaldatum."
        : "Pay immediately via the attached iDEAL QR code or on cjib.nl using the fine reference number before the deadline.",
      legalTip: isAr
        ? "إذا لم تكن أنت من يقود السيارة أو ترغب في الاعتراض، يمكنك تقديم طعن قانوني عبر DigiD خلال ٦ أسابيع من تاريخ الرسالة."
        : isNl
        ? "Als u niet reed of bezwaar wilt maken, kunt u binnen 6 weken na dagtekening beroep instellen via DigiD."
        : "If you were not driving or wish to appeal, you can lodge an objection via DigiD within 6 weeks of the letter date.",
    };
  }

  if (sampleType === "ind") {
    return {
      success: true,
      sender: isAr ? "دائرة الهجرة والتجنيس الهولندية (IND)" : isNl ? "Immigratie- en Naturalisatiedienst (IND)" : "Dutch Immigration Service (IND)",
      authorityKey: "ind",
      urgency: "high",
      subject: isAr ? "تذكير بطلب تجديد بطاقة الإقامة المؤقتة" : isNl ? "Herinnering verlenging tijdelijke verblijfsvergunning" : "Reminder: Renewal of Temporary Residence Permit",
      deadline: isAr ? formatLocalizedDigits("01/11/2026", "ar") : "01/11/2026",
      amount: null,
      summary: isAr
        ? [
            "تقترب بطاقة إقامتك المؤقتة الحالية من نهاية صلاحيتها خلال الأشهر الثلاثة القادمة.",
            "تطلب دائرة الهجرة البدء بإجراءات طلب التمديد قبل ٣ أشهر من تاريخ الانتهاء لتفادي انقطاع الإقامة القانونية.",
            "يتطلب التقديم الدخول عبر حساب DigiD ورفع الوثائق المحدثة.",
          ]
        : isNl
        ? [
            "Uw huidige verblijfsvergunning verloopt binnen de komende drie maanden.",
            "De IND adviseert om de verlengingsaanvraag tijdig in te dienen.",
            "Inloggen met DigiD is vereist om de aanvraag online in te dienen.",
          ]
        : [
            "Your temporary residence permit expires within the next three months.",
            "The IND advises submitting your renewal application in advance.",
            "DigiD login is required to submit the application online.",
          ],
      actionRequired: isAr
        ? "الدخول إلى موقع ind.nl عبر DigiD وملء استمارة تجديد الإقامة ورفع وثائق السكن والعمل الحالية."
        : isNl
        ? "Log in op ind.nl met uw DigiD, vul het verlengingsformulier in en upload de vereiste documenten."
        : "Log into ind.nl with your DigiD, complete the extension application, and upload required documents.",
      legalTip: isAr
        ? "احرص على ألا ينتهي تصريح إقامتك دون تقديم الطلب، لأن ذلك قد يؤدي إلى فجوة إقامة (Verblijfsgat) تؤثر على حق التقديم للجنسية مستقبلاً."
        : isNl
        ? "Zorg dat u tijdig aanvraagt om een verblijfsgat te voorkomen, wat invloed heeft op een toekomstige naturalisatieaanvraag."
        : "Ensure you apply before expiry to prevent a residency gap, which affects future Dutch citizenship eligibility.",
    };
  }

  return {
    success: true,
    sender: isAr ? "مصلحة الضرائب الهولندية (Belastingdienst)" : isNl ? "Belastingdienst (Toeslagen)" : "Dutch Tax & Benefits Service (Belastingdienst)",
    authorityKey: "belastingdienst",
    urgency: "medium",
    subject: isAr ? "تحديد المبالغ المستحقة لبدل الإيجار والتأمين الصحي (Voorschotbeschikking)" : isNl ? "Voorschotbeschikking Toeslagen" : "Advance Allowance Assessment (Toeslagen)",
    deadline: isAr ? formatLocalizedDigits("30/11/2026", "ar") : "30/11/2026",
    amount: isAr ? "€ " + formatLocalizedDigits("382.00", "ar") : "€ 382.00",
    summary: isAr
      ? [
          "تم حساب مخصصات بدل السكن (Huurtoeslag) وبدل التأمين الصحي (Zorgtoeslag) للعام الجاري.",
          "المبلغ المحسوب هو دفعة مسبقة تعتمد على الدخل السنوي المتوقع الذي سجلته في البلدية والضرائب.",
          "إذا تغير دخلك أو تزوجت أو غيّر أحد الساكنين معك عمله، يجب تعديل البيانات فوراً.",
        ]
      : isNl
      ? [
          "Berekening van voorschot huurtoeslag en zorgtoeslag voor het lopende jaar.",
          "Het bedrag is gebaseerd op uw geschatte toetsingsinkomen.",
          "Geef wijzigingen in uw inkomen of leefsituatie direct door.",
        ]
      : [
          "Calculation of advance rent allowance and health care allowance.",
          "The amount is based on your estimated annual household income.",
          "Report any income or living situation changes immediately to avoid repayments.",
        ],
    actionRequired: isAr
      ? "مراجعة الدخل التقديري المكتوب في الخطاب والتأكد من مطابقته لدخلك الفعلي الحالي عبر toeslagen.nl."
      : isNl
      ? "Controleer het geschatte inkomen op toeslagen.nl en pas het aan indien uw werkelijke inkomen afwijkt."
      : "Verify your estimated income on toeslagen.nl and update it if your actual income has changed.",
    legalTip: isAr
      ? "انتبه دائماً: إذا زاد دخلك ولم تقم بتحديثه، ستطالبك مصلحة الضرائب بإرجاع المبالغ الزائدة في العام القادم."
      : isNl
      ? "Let op: bij een hoger inkomen zonder aanpassing moet u later toeslag terugbetalen."
      : "Always update your income if it rises, otherwise you will have to repay excess benefits next year.",
  };
}

export async function POST(req: Request) {
  const flagBlock = await guardFeatureApi("brief_scanner");
  if (flagBlock) return flagBlock;

  const user = await getSessionUser(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await tooManyShared(scanLimiter, user.id);
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const image = typeof body?.image === "string" ? body.image.trim() : "";
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const letterType = typeof body?.letterType === "string" ? body.letterType.trim() : "";
    const locale = ["ar", "en", "nl"].includes(body?.locale) ? body.locale : "ar";

    // 1) Real image/PDF analysis via Vision AI
    if (image) {
      const match = image.match(DATA_URI_RE);
      if (!match) {
        return NextResponse.json({ error: "Unsupported image/PDF format" }, { status: 400 });
      }
      const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
      const base64Data = match[2];
      const approxBytes = Math.floor((base64Data.length * 3) / 4);
      if (approxBytes > MAX_SCAN_BYTES) {
        return NextResponse.json({ error: "File exceeds 6MB limit" }, { status: 413 });
      }

      const quotaRes = await consumeServiceQuota(user.id, "scan_letter");
      if (!quotaRes.ok) {
        if (!quotaRes.quota) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        return buildQuotaBlockedResponse(quotaRes.quota, req);
      }

      const raw = await generateVisionJson(
        [
          { text: "Analyze this Dutch official letter and extract the structured JSON fields." },
          { inlineData: { mimeType, data: base64Data } },
        ],
        buildScanPrompt(locale)
      );
      const parsed = parseJsonObject(raw);
      if (!parsed) {
        return NextResponse.json({ error: "Could not parse AI letter analysis" }, { status: 502 });
      }
      return NextResponse.json({ success: true, ...normalizeScanOutput(parsed, locale), quota: quotaRes.quota });
    }

    // 2) Real text analysis via LLM provider
    if (text) {
      if (text.length > 12_000) {
        return NextResponse.json({ error: "Letter text too long" }, { status: 400 });
      }

      const quotaRes = await consumeServiceQuota(user.id, "scan_letter");
      if (!quotaRes.ok) {
        if (!quotaRes.quota) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        return buildQuotaBlockedResponse(quotaRes.quota, req);
      }

      const raw = await generateText(
        `Analyze this Dutch official letter text:\n\n${text}`,
        buildScanPrompt(locale),
        { responseFormat: "json" }
      );
      const parsed = parseJsonObject(raw);
      if (!parsed) {
        return NextResponse.json({ error: "Could not parse AI letter analysis" }, { status: 502 });
      }
      return NextResponse.json({ success: true, ...normalizeScanOutput(parsed, locale), quota: quotaRes.quota });
    }

    // 3) Interactive demo samples when no file/text was provided
    const sampleType = letterType || "belastingdienst";
    return NextResponse.json(getDemoSample(sampleType, locale));
  } catch (err: unknown) {
    logger.error("API/ai/scan-letter", "error:", err);
    return NextResponse.json({ error: "Failed to parse letter" }, { status: 500 });
  }
}
