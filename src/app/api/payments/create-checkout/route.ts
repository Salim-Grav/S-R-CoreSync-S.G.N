import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";
import { logger } from "@/lib/logger";
import { formatAmount, resolveAmount } from "@/lib/payment-plans";
import { isMollieKeyConfigured } from "@/lib/payments/mollie";
import { ORG_BANK, ORG_LEGAL } from "@/lib/organization";
import { guardFeatureApi } from "@/lib/feature-flags";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      description = "SGN Lidmaatschap / Donatie",
      issuer = "ing",
      locale = "nl",
      type = "membership",
      planId = "supporter",
    } = body;

    // حماية الخدمة: التبرعات تتبع علم "solidarity" والعضويات تتبع علم "pricing"
    const flagBlock = await guardFeatureApi(type === "donation" ? "solidarity" : "pricing");
    if (flagBlock) return flagBlock;

    // 🔒 المبلغ يُحسم على الخادم — لا نثق أبداً بـ amount القادم من العميل للباقات.
    const resolved = resolveAmount(String(type), String(planId), body.amount);
    if (!resolved.ok) {
      return NextResponse.json(
        { success: false, error: resolved.error === "unknown_plan" ? "Unknown plan" : "Invalid amount" },
        { status: 400 }
      );
    }
    const parsedAmount = formatAmount(resolved.amount);
    const session = await getServerSession(authOptions);

    const mollieApiKey = process.env.MOLLIE_API_KEY;

    if (isMollieKeyConfigured(mollieApiKey)) {
      try {
        const mollieRes = await fetch("https://api.mollie.com/v2/payments", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${mollieApiKey.trim()}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: {
              currency: "EUR",
              value: parsedAmount,
            },
            description,
            redirectUrl: `${SITE_URL}/${locale}/pricing?payment=success`,
            webhookUrl: `${SITE_URL}/api/payments/webhook`,
            method: "ideal",
            metadata: {
              userId: session?.user?.id || null,
              type,
              planId,
            },
          }),
        });

        if (mollieRes.ok) {
          const mollieData = await mollieRes.json();
          return NextResponse.json({
            success: true,
            checkoutUrl: mollieData._links?.checkout?.href,
            paymentId: mollieData.id,
          });
        }
      } catch (e) {
        logger.error("API/payments/create-checkout", "Mollie API error, falling back to direct bank flow:", e);
      }
    }

    // Direct Dutch ABN AMRO ANBI Official Bank Transfer & iDEAL fallback flow
    const paymentRef = `SGN-${Math.floor(100000 + Math.random() * 900000)}`;

    return NextResponse.json({
      success: true,
      mode: "direct_ideal_transfer",
      paymentReference: paymentRef,
      amount: parsedAmount,
      currency: "EUR",
      bankAccount: {
        accountName: ORG_BANK.accountName,
        iban: ORG_BANK.iban,
        bic: ORG_BANK.bic,
        bankName: ORG_BANK.bankName,
        kvk: ORG_LEGAL.kvk,
        rsin: ORG_LEGAL.rsin,
      },
      instructions: locale === "ar"
        ? `يرجى استخدام الرمز المرجعي (${paymentRef}) عند التحويل عبر بنكك الهولندي لتوثيق السداد تلقائياً.`
        : locale === "nl"
        ? `Gebruik het betalingskenmerk (${paymentRef}) bij uw overboeking voor automatische verwerking.`
        : `Please include the reference (${paymentRef}) in your Dutch bank transfer for automated processing.`,
    });
  } catch (error: any) {
    logger.error("API/payments/create-checkout", "Payment creation error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to initiate payment session" },
      { status: 500 }
    );
  }
}
