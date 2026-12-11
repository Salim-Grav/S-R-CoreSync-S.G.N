import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";
import { formatLocalizedDigits } from "@/lib/language-guard";
import {
  classifyStatus,
  fetchMolliePayment,
  isMollieKeyConfigured,
  ledgerKey,
  parseAmount,
  parseLedger,
  parseWebhookPaymentId,
  paymentMetadata,
  type LedgerEntry,
} from "@/lib/payments/mollie";

/**
 * Mollie webhook — المصدر الوحيد لتأكيد الدفعات.
 *
 * قواعد صارمة:
 * 1) **لا نثق بجسم الطلب**: نأخذ `id` فقط ثم نعيد جلب الدفعة من Mollie بمفتاح
 *    الـAPI (المصدر الموثوق الوحيد للحالة والمبلغ).
 * 2) **لا إشعار قبل التأكيد**: الإدارة تُشعَر بعد `paid` فقط.
 * 3) **idempotent**: كل دفعة تُسجَّل في `AppSetting` بمفتاح `mollie:payment:<id>`
 *    فلا يتكرّر التبرّع ولا الإشعار عند إعادة إرسال Mollie للـwebhook.
 * 4) **فشل المعالجة = 5xx** لتعيد Mollie المحاولة (لا 200 كاذب).
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.MOLLIE_API_KEY;
  if (!isMollieKeyConfigured(apiKey)) {
    logger.warn("Payments/webhook", "MOLLIE_API_KEY missing or invalid — webhook ignored");
    return NextResponse.json({ ok: false, error: "mollie_not_configured" }, { status: 503 });
  }

  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const paymentId = parseWebhookPaymentId(raw);
  if (!paymentId) {
    logger.warn("Payments/webhook", `Missing or malformed payment id in webhook body`);
    return NextResponse.json({ ok: false, error: "invalid_payment_id" }, { status: 400 });
  }

  const payment = await fetchMolliePayment(paymentId, apiKey);
  if (!payment) {
    logger.error("Payments/webhook", `Could not verify payment ${paymentId} with Mollie`);
    return NextResponse.json({ ok: false, error: "verification_failed" }, { status: 502 });
  }

  const outcome = classifyStatus(payment.status);
  const key = ledgerKey(paymentId);

  const existingRow = await prisma.appSetting.findUnique({ where: { key } });
  const existing = parseLedger(existingRow?.value);

  if (outcome === "ignored") {
    // open / pending / failed / canceled / expired: لا شيء نطبّقه، ولا نكرّر المحاولة
    return NextResponse.json({ ok: true, handled: false, status: payment.status ?? null });
  }

  if (outcome === "refunded") {
    if (existing?.status === "refunded") {
      return NextResponse.json({ ok: true, handled: false, status: payment.status ?? null });
    }
    if (existing?.donationId) {
      await prisma.donation.update({
        where: { id: existing.donationId },
        data: { status: "refunded" },
      });
    }
    const entry: LedgerEntry = {
      status: "refunded",
      type: existing?.type ?? paymentMetadata(payment).type,
      planId: existing?.planId ?? paymentMetadata(payment).planId,
      amount: existing?.amount ?? parseAmount(payment.amount?.value),
      donationId: existing?.donationId ?? null,
      at: new Date().toISOString(),
    };
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: JSON.stringify(entry) },
      update: { value: JSON.stringify(entry) },
    });
    logger.info("Payments/webhook", `Payment ${paymentId} marked refunded/charged back`);
    return NextResponse.json({ ok: true, handled: true, status: payment.status });
  }

  // outcome === "paid"
  if (existing?.status === "paid") {
    return NextResponse.json({ ok: true, handled: false, status: "paid", duplicate: true });
  }

  // نحجز الدفعة أولاً: إن سبقنا طلب متزامن، القيد الفريد يفشل ونتجاهل بهدوء.
  try {
    await prisma.appSetting.create({
      data: { key, value: JSON.stringify({ status: "paid", claimed: true }) },
    });
  } catch (err) {
    const duplicate = parseLedger((await prisma.appSetting.findUnique({ where: { key } }))?.value);
    if (duplicate) {
      return NextResponse.json({ ok: true, handled: false, status: "paid", duplicate: true });
    }
    logger.error("Payments/webhook", "Could not claim payment ledger entry:", err);
    return NextResponse.json({ ok: false, error: "claim_failed" }, { status: 503 });
  }

  try {
    const amount = parseAmount(payment.amount?.value);
    const currency = payment.amount?.currency || "EUR";
    const meta = paymentMetadata(payment);

    let donationId: string | null = null;

    if (meta.type === "donation") {
      if (!amount) throw new Error("Paid donation without a valid amount");
      const user = meta.userId
        ? await prisma.user.findUnique({ where: { id: meta.userId } })
        : null;
      const donation = await prisma.donation.create({
        data: {
          name: user?.name?.trim() || "Mollie",
          email: user?.email ?? null,
          amount,
          currency,
          paymentMethod: "mollie",
          status: "paid",
          paidAt: new Date(),
          message: `Mollie ${paymentId}`,
        },
      });
      donationId = donation.id;
    }

    const entry: LedgerEntry = {
      status: "paid",
      type: meta.type,
      planId: meta.planId,
      amount,
      donationId,
      at: new Date().toISOString(),
    };
    await prisma.appSetting.update({ where: { key }, data: { value: JSON.stringify(entry) } });

    // الإشعار بعد التأكيد فقط
    const amountLabel = amount ? `€${amount.toFixed(2)}` : "—";
    const admins = await prisma.user.findMany({ where: { role: "admin" } });
    if (admins.length > 0) {
      const title = getApiMessage("ar", "api.paymentConfirmed");
      const message = getApiMessage("ar", "api.paymentConfirmedMessage", {
        amount: formatLocalizedDigits(amountLabel, "ar"),
        reference: formatLocalizedDigits(paymentId, "ar"),
        type:
          meta.type === "donation"
            ? getApiMessage("ar", "api.paymentTypeDonation")
            : getApiMessage("ar", "api.paymentTypeMembership"),
      });
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          title,
          message,
          link: "/dashboard/v2/finance",
        })),
      });
    }

    logger.info(
      "Payments/webhook",
      `Payment ${paymentId} confirmed (${meta.type}${meta.planId ? `/${meta.planId}` : ""}, ${amountLabel})`
    );

    return NextResponse.json({ ok: true, handled: true, status: "paid", donationId });
  } catch (err) {
    logger.error("Payments/webhook", `Failed to apply paid payment ${paymentId}:`, err);
    // نحرّر الحجز حتى تعيد Mollie المحاولة بدل أن تُفقد الدفعة
    await prisma.appSetting.delete({ where: { key } }).catch(() => undefined);
    return NextResponse.json({ ok: false, error: "processing_failed" }, { status: 503 });
  }
}

export function GET() {
  return NextResponse.json(
    { ok: false, error: "method_not_allowed" },
    { status: 405, headers: { Allow: "POST" } }
  );
}
