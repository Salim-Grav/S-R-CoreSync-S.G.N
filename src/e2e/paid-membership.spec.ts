import { test, expect } from "@playwright/test";

test.describe("Paid Membership Flow (E2E)", () => {
    const locales = ["ar", "en", "nl"] as const;

    // Mock Mollie API to avoid real external calls and charges
    test.beforeEach(({ page }) => {
        // Block any real Mollie/Stripe network calls
        page.route("https://api.mollie.com/**", (route) => {
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "tr_test_123456",
                    _links: {
                        checkout: { href: "https://mollie.test/checkout/tr_test_123456" },
                    },
                }),
            });
        });
    });

    for (const locale of locales) {
        test.describe(`Locale: ${locale}`, () => {
            test("renders membership plans with translated text (no raw i18n keys)", async ({ page }) => {
                await page.goto(`/${locale}/pricing`);

                // Page should load without raw i18n keys (underscore patterns like pricingCheckout.title)
                const bodyText = await page.locator("body").innerText();
                expect(bodyText).not.toContain("pricingCheckout.");
                expect(bodyText).not.toContain("paidMembership.");
                expect(bodyText).not.toContain("{{");
                expect(bodyText).not.toContain("}}");

                // Verify plan cards are visible with translated names
                await expect(page.getByText(/Free Member|Community Member|عضو مسجل|Standaard Lid/)).toBeVisible();
                await expect(page.getByText(/Gold VIP Membership|العضوية الذهبية|Gouden Lidmaatschap/)).toBeVisible();
                await expect(page.getByText(/Silver Business|باقة الأعمال الفضية|Zilver Zakelijk/)).toBeVisible();
                await expect(page.getByText(/Gold Business|باقة الأعمال الذهبية|Goud Zakelijk/)).toBeVisible();

                // Verify prices are displayed
                await expect(page.getByText(/€ 0/)).toBeVisible();
                await expect(page.getByText(/€ 2\.99|€ 29\.00|€ 15|€ 49/)).toBeVisible();

                // RTL check for Arabic
                if (locale === "ar") {
                    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
                    await expect(page.locator("[dir='rtl'], [dir='rtl'] *")).toBeVisible();
                }
            });

            test("initiates checkout flow and shows bank transfer details", async ({ page }) => {
                await page.goto(`/${locale}/pricing`);

                // Select a paid plan (e.g., Silver)
                const silverButton = page.getByRole("button", {
                    name: /تسجيل باقة فضية|Choose Silver|Kies Zilver/,
                });
                await expect(silverButton).toBeVisible();
                await silverButton.click();

                // Checkout modal should open
                await expect(page.getByRole("dialog")).toBeVisible();
                await expect(page.getByText(/إتمام الاشتراك|Complete your membership|Lidmaatschap afronden/)).toBeVisible();

                // Click Continue to initiate payment
                const continueButton = page.getByRole("button", {
                    name: /متابعة|Continue|Doorgaan/,
                });
                await expect(continueButton).toBeVisible();
                await continueButton.click();

                // Bank transfer details should appear (Mollie not configured in test env)
                await expect(page.getByText(/بيانات التحويل البنكي|Bank transfer details|Gegevens voor de overschrijving/)).toBeVisible();
                await expect(page.getByText(/المبلغ|Amount|Bedrag/)).toBeVisible();
                await expect(page.getByText(/الرمز المرجعي|Payment reference|Betalingskenmerk/)).toBeVisible();
                await expect(page.getByText(/اسم الحساب|Account name|Rekeninghouder/)).toBeVisible();
                await expect(page.getByText(/رقم الحساب البنكي|IBAN/)).toBeVisible();
                await expect(page.getByText(/رمز البنك|BIC/)).toBeVisible();
                await expect(page.getByText(/البنك|Bank/)).toBeVisible();

                // Close button should work
                const closeButton = page.getByRole("button", { name: /إغلاق|Close|Sluiten/ });
                await expect(closeButton).toBeVisible();
                await closeButton.click();

                // Modal should close
                await expect(page.getByRole("dialog")).not.toBeVisible();
            });

            test("cancel button closes checkout modal", async ({ page }) => {
                await page.goto(`/${locale}/pricing`);

                // Select Gold plan
                const goldButton = page.getByRole("button", {
                    name: /تسجيل باقة ذهبية|Choose Gold|Kies Goud/,
                });
                await expect(goldButton).toBeVisible();
                await goldButton.click();

                await expect(page.getByRole("dialog")).toBeVisible();

                // Click Cancel
                const cancelButton = page.getByRole("button", { name: /إلغاء|Cancel|Annuleren/ });
                await expect(cancelButton).toBeVisible();
                await cancelButton.click();

                // Modal should close
                await expect(page.getByRole("dialog")).not.toBeVisible();
            });

            test("shows error state when payment creation fails", async ({ page }) => {
                // Intercept the create-checkout API to return an error
                await page.route("**/api/payments/create-checkout", (route) => {
                    return route.fulfill({
                        status: 400,
                        contentType: "application/json",
                        body: JSON.stringify({ success: false, error: "Unknown plan" }),
                    });
                });

                await page.goto(`/${locale}/pricing`);

                // Select a plan
                const vipButton = page.getByRole("button", {
                    name: /ترقية إلى VIP الذهبية|Upgrade to VIP|Word VIP Lid/,
                });
                await expect(vipButton).toBeVisible();
                await vipButton.click();

                await expect(page.getByRole("dialog")).toBeVisible();

                // Click Continue - should show error
                const continueButton = page.getByRole("button", {
                    name: /متابعة|Continue|Doorgaan/,
                });
                await continueButton.click();

                // Error message should appear
                await expect(page.getByText(/تعذّر إنشاء طلب الدفع|We could not create the payment request|De betaalopdracht kon niet worden aangemaakt/)).toBeVisible();
            });

            test("handles payment success callback URL", async ({ page }) => {
                // Navigate directly to the success callback URL
                await page.goto(`/${locale}/pricing?payment=success`);

                // Page should load without errors
                await expect(page.locator("body")).toBeVisible();
                await expect(page.getByText(/Free Member|Community Member|عضو مسجل|Standaard Lid/)).toBeVisible();
            });
        });
    }

    test("free member plan is disabled and not selectable", async ({ page }) => {
        await page.goto("/ar/pricing");

        const freeButton = page.getByRole("button", { name: /خطتك الحالية|Current Plan|Huidige plan/ });
        await expect(freeButton).toBeDisabled();
    });

    test("VIP plan switches between monthly and yearly billing", async ({ page }) => {
        await page.goto("/en/pricing");

        // Initially monthly
        await expect(page.getByText(/2\.99/)).toBeVisible();

        // Switch to yearly
        const yearlyButton = page.getByRole("button", { name: /Yearly| jaarlijks|سنوياً/ });
        await yearlyButton.click();

        // Should show yearly price
        await expect(page.getByText(/29\.00/)).toBeVisible();
    });
});
