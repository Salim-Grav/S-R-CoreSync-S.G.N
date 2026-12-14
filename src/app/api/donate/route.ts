import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";
import { resolveAmount } from "@/lib/payment-plans";
import { ORG_BANK } from "@/lib/organization";
import { guardFeatureApi } from "@/lib/feature-flags";

// 🔐 حماية من إغراق جدول التبرعات بسجلات وهمية
const donateLimiter = createSharedRateLimiter({ maxRequests: 10, windowMs: 10 * 60_000, name: "donate" });

const MAX_NAME = 120;
const MAX_MESSAGE = 1000;
const MAX_CONTACT = 120;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, key, vars);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(req: Request) {
  const flagBlock = await guardFeatureApi("solidarity");
  if (flagBlock) return flagBlock;

  const limited = await tooManyShared(donateLimiter, clientKey(req));
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));

    const name = asString(body?.name);
    const email = asString(body?.email);
    const phone = asString(body?.phone);
    const message = asString(body?.message);
    // لا نثق بقيمة قادمة من العميل: إما تحويل بنكي أو نقداً، وأي شيء آخر = تحويل بنكي.
    const paymentMethod = body?.paymentMethod === "cash" ? "cash" : "bank";

    if (!name) {
      return NextResponse.json({ error: t(req, "api.fieldRequired") }, { status: 400 });
    }
    if (name.length > MAX_NAME || phone.length > MAX_CONTACT) {
      return NextResponse.json({ error: t(req, "api.fieldTooLong") }, { status: 400 });
    }
    if (email && (email.length > MAX_CONTACT || !EMAIL_RE.test(email))) {
      return NextResponse.json({ error: t(req, "api.emailInvalid") }, { status: 400 });
    }
    if (message.length > MAX_MESSAGE) {
      return NextResponse.json({ error: t(req, "api.fieldTooLong") }, { status: 400 });
    }

    // المبلغ يُحسم على الخادم (١ … ٥٠٠٠ €) — لا نأخذ ما يرسله العميل كما هو.
    const resolved = resolveAmount("donation", "", body?.amount);
    if (!resolved.ok) {
      return NextResponse.json({ error: t(req, "api.invalidAmount") }, { status: 400 });
    }
    const amount = resolved.amount;

    const donation = await prisma.donation.create({
      data: {
        name,
        email: email || null,
        phone: phone || null,
        amount,
        message: message || null,
        paymentMethod,
        status: "pending",
      },
    });

    // إشعار الإدارة باستعلام واحد (بدل استعلام لكل مدير)
    const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { id: true } });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          title: t(req, "api.newDonation"),
          message: t(req, "api.newDonationMessage", { amount: `€${amount}`, name }),
          link: "/dashboard/v2/finance",
        })),
      });
    }

    // الدفع الإلكتروني (Mollie) مؤجَّل: لا نرجّع أي رابط دفع وهمي — التبرّع يُسجَّل
    // بحالة pending مع بيانات الحساب الحقيقي للمؤسسة.
    return NextResponse.json({
      success: true,
      donationId: donation.id,
      amount,
      paymentMethod,
      bankDetails: {
        iban: ORG_BANK.iban,
        bic: ORG_BANK.bic,
        bankName: ORG_BANK.bankName,
        accountHolder: ORG_BANK.accountName,
      },
    });
  } catch (error) {
    logger.error("API/donate", error);
    return NextResponse.json({ error: t(req, "api.internalError") }, { status: 500 });
  }
}
