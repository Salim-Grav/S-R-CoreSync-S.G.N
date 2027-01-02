# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: paid-membership.spec.ts >> Paid Membership Flow (E2E) >> Locale: en >> cancel button closes checkout modal
- Location: src\e2e\paid-membership.spec.ts:91:13

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: /تسجيل باقة ذهبية|Choose Gold|Kies Goud/ })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('button', { name: /تسجيل باقة ذهبية|Choose Gold|Kies Goud/ }) with timeout 5000ms
  - waiting for getByRole('button', { name: /تسجيل باقة ذهبية|Choose Gold|Kies Goud/ })

```

```yaml
- text: Saturday, 2 January 2027
- link "Prayer Times":
  - /url: /en/prayers
- link "Emergency Guide (SOS)":
  - /url: /en/emergency
- link "Facebook":
  - /url: https://www.facebook.com/DeSyrischeGemeenschapInNederland
- link "Instagram":
  - /url: https://www.instagram.com/sgn_syria/
- link "YouTube":
  - /url: https://www.youtube.com/@SY-NL
- link "Twitter":
  - /url: https://x.com/SGN2098551
- link "TikTok":
  - /url: https://www.tiktok.com/@sgn_syria
  - img
- text: "|"
- button "EN"
- banner:
  - link "SGN Logo Syrian Community in the Netherlands":
    - /url: /en
    - img "SGN Logo"
    - img
    - text: Syrian Community in the Netherlands
    - img
  - link "Login":
    - /url: /en/login
  - button "Night mode"
  - navigation:
    - link "Home":
      - /url: /en
    - link "Community News":
      - /url: /en/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D8%A7%D9%84%D8%AC%D8%A7%D9%84%D9%8A%D8%A9
    - link "Syria News":
      - /url: /en/news?newsCategory=syria
    - link "Netherlands News":
      - /url: /en/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D9%87%D9%88%D9%84%D9%86%D8%AF%D8%A7
    - link "Europe News":
      - /url: /en/news?category=%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20%D8%A3%D9%88%D8%B1%D9%88%D8%A8%D8%A7
    - link "Economy":
      - /url: /en/news?category=%D8%A7%D9%82%D8%AA%D8%B5%D8%A7%D8%AF%20%D9%88%D8%A3%D8%B9%D9%85%D8%A7%D9%84
    - link "Technology":
      - /url: /en/technology
    - link "Culture":
      - /url: /en/news?category=%D8%AB%D9%82%D8%A7%D9%81%D8%A9%20%D9%88%D9%81%D9%86
    - link "Videos":
      - /url: /en/news?category=%D9%81%D9%8A%D8%AF%D9%8A%D9%88%D9%87%D8%A7%D8%AA
    - link "Events":
      - /url: /en/events
    - link "Photo Gallery":
      - /url: /en/gallery
- main:
  - text: Platform Rollout
  - heading "Service temporarily paused until activation" [level=1]
  - paragraph: This service is temporarily paused as part of the phased rollout and will be activated once partner agreements are finalized. You can currently use Prayer Times and the Emergency Guide.
  - link "Back to Home":
    - /url: /en
- contentinfo:
  - img "SGN Logo"
  - img
  - heading "Syrian Community in the Netherlands" [level=3]
  - img
  - paragraph: A social body and non-profit organization concerned with the affairs of expats and serving their interests through official communication channels with the host country.
  - link "TikTok":
    - /url: https://www.tiktok.com/@sgn_syria
    - img
  - link "Twitter":
    - /url: https://x.com/SGN2098551
  - link "YouTube":
    - /url: https://www.youtube.com/@SY-NL
  - link "Instagram":
    - /url: https://www.instagram.com/sgn_syria/
  - link "Facebook":
    - /url: https://www.facebook.com/DeSyrischeGemeenschapInNederland
  - link "www.sy-nl.com":
    - /url: https://www.sy-nl.com
  - heading "Registration & Legal Transparency" [level=4]
  - text: KvK Trade Register Number 96718943 RSIN Tax Number 867730286 Legal Status Officially Registered Association Institution subject to auditing and transparency
  - heading "Official Bank Account (ANBI)" [level=4]
  - paragraph: All subscriptions and contributions are directed to support the educational, medical, and humanitarian activities of the community.
  - text: Official Bank Account (IBAN) NL90 ABNA 0148 7498 95
  - button "📋 Copy Account"
  - text: Tax-exempt public benefit institution
  - heading "Quick Links & Contact Info" [level=4]
  - list:
    - listitem:
      - link "info@sy-nl.com":
        - /url: mailto:info@sy-nl.com
    - listitem:
      - link "+31 6 24 79 88 87":
        - /url: https://wa.me/31624798887
    - listitem:
      - link "Laan van Meerdervoort 53-D 2517 AE Den Haag":
        - /url: https://www.google.com/maps/place/Laan+van+Meerdervoort+53-D,+2517+AE+Den+Haag
  - link "Emergency Guide (SOS)":
    - /url: /en/emergency
  - link "Prayer Times":
    - /url: /en/prayers
  - link "About Us":
    - /url: /en/about
  - link "Internal Regulations":
    - /url: /en/regulations
  - link "Volunteer Now":
    - /url: /en/volunteer
  - link "Contact Us":
    - /url: /en/contact
  - paragraph: © 2027 All rights reserved
  - text: Statute officially approved by the general assembly.
  - link "Privacy":
    - /url: /en/privacy
  - link "Terms":
    - /url: /en/terms
  - link "Engineered by S&R CoreSync":
    - /url: https://sr-coresync.com/?utm_source=sgn_platform&utm_medium=footer
- button "AI Assistant"
- region "Notifications (F8)":
  - list
- alert
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | test.describe("Paid Membership Flow (E2E)", () => {
  4   |     const locales = ["ar", "en", "nl"] as const;
  5   | 
  6   |     // Mock Mollie API to avoid real external calls and charges
  7   |     test.beforeEach(({ page }) => {
  8   |         // Block any real Mollie/Stripe network calls
  9   |         page.route("https://api.mollie.com/**", (route) => {
  10  |             return route.fulfill({
  11  |                 status: 200,
  12  |                 contentType: "application/json",
  13  |                 body: JSON.stringify({
  14  |                     id: "tr_test_123456",
  15  |                     _links: {
  16  |                         checkout: { href: "https://mollie.test/checkout/tr_test_123456" },
  17  |                     },
  18  |                 }),
  19  |             });
  20  |         });
  21  |     });
  22  | 
  23  |     for (const locale of locales) {
  24  |         test.describe(`Locale: ${locale}`, () => {
  25  |             test("renders membership plans with translated text (no raw i18n keys)", async ({ page }) => {
  26  |                 await page.goto(`/${locale}/pricing`);
  27  | 
  28  |                 // Page should load without raw i18n keys (underscore patterns like pricingCheckout.title)
  29  |                 const bodyText = await page.locator("body").innerText();
  30  |                 expect(bodyText).not.toContain("pricingCheckout.");
  31  |                 expect(bodyText).not.toContain("paidMembership.");
  32  |                 expect(bodyText).not.toContain("{{");
  33  |                 expect(bodyText).not.toContain("}}");
  34  | 
  35  |                 // Verify plan cards are visible with translated names
  36  |                 await expect(page.getByText(/Free Member|Community Member|عضو مسجل|Standaard Lid/)).toBeVisible();
  37  |                 await expect(page.getByText(/Gold VIP Membership|العضوية الذهبية|Gouden Lidmaatschap/)).toBeVisible();
  38  |                 await expect(page.getByText(/Silver Business|باقة الأعمال الفضية|Zilver Zakelijk/)).toBeVisible();
  39  |                 await expect(page.getByText(/Gold Business|باقة الأعمال الذهبية|Goud Zakelijk/)).toBeVisible();
  40  | 
  41  |                 // Verify prices are displayed
  42  |                 await expect(page.getByText(/€ 0/)).toBeVisible();
  43  |                 await expect(page.getByText(/€ 2\.99|€ 29\.00|€ 15|€ 49/)).toBeVisible();
  44  | 
  45  |                 // RTL check for Arabic
  46  |                 if (locale === "ar") {
  47  |                     await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  48  |                     await expect(page.locator("[dir='rtl'], [dir='rtl'] *")).toBeVisible();
  49  |                 }
  50  |             });
  51  | 
  52  |             test("initiates checkout flow and shows bank transfer details", async ({ page }) => {
  53  |                 await page.goto(`/${locale}/pricing`);
  54  | 
  55  |                 // Select a paid plan (e.g., Silver)
  56  |                 const silverButton = page.getByRole("button", {
  57  |                     name: /تسجيل باقة فضية|Choose Silver|Kies Zilver/,
  58  |                 });
  59  |                 await expect(silverButton).toBeVisible();
  60  |                 await silverButton.click();
  61  | 
  62  |                 // Checkout modal should open
  63  |                 await expect(page.getByRole("dialog")).toBeVisible();
  64  |                 await expect(page.getByText(/إتمام الاشتراك|Complete your membership|Lidmaatschap afronden/)).toBeVisible();
  65  | 
  66  |                 // Click Continue to initiate payment
  67  |                 const continueButton = page.getByRole("button", {
  68  |                     name: /متابعة|Continue|Doorgaan/,
  69  |                 });
  70  |                 await expect(continueButton).toBeVisible();
  71  |                 await continueButton.click();
  72  | 
  73  |                 // Bank transfer details should appear (Mollie not configured in test env)
  74  |                 await expect(page.getByText(/بيانات التحويل البنكي|Bank transfer details|Gegevens voor de overschrijving/)).toBeVisible();
  75  |                 await expect(page.getByText(/المبلغ|Amount|Bedrag/)).toBeVisible();
  76  |                 await expect(page.getByText(/الرمز المرجعي|Payment reference|Betalingskenmerk/)).toBeVisible();
  77  |                 await expect(page.getByText(/اسم الحساب|Account name|Rekeninghouder/)).toBeVisible();
  78  |                 await expect(page.getByText(/رقم الحساب البنكي|IBAN/)).toBeVisible();
  79  |                 await expect(page.getByText(/رمز البنك|BIC/)).toBeVisible();
  80  |                 await expect(page.getByText(/البنك|Bank/)).toBeVisible();
  81  | 
  82  |                 // Close button should work
  83  |                 const closeButton = page.getByRole("button", { name: /إغلاق|Close|Sluiten/ });
  84  |                 await expect(closeButton).toBeVisible();
  85  |                 await closeButton.click();
  86  | 
  87  |                 // Modal should close
  88  |                 await expect(page.getByRole("dialog")).not.toBeVisible();
  89  |             });
  90  | 
  91  |             test("cancel button closes checkout modal", async ({ page }) => {
  92  |                 await page.goto(`/${locale}/pricing`);
  93  | 
  94  |                 // Select Gold plan
  95  |                 const goldButton = page.getByRole("button", {
  96  |                     name: /تسجيل باقة ذهبية|Choose Gold|Kies Goud/,
  97  |                 });
> 98  |                 await expect(goldButton).toBeVisible();
      |                                          ^ Error: expect(locator).toBeVisible() failed
  99  |                 await goldButton.click();
  100 | 
  101 |                 await expect(page.getByRole("dialog")).toBeVisible();
  102 | 
  103 |                 // Click Cancel
  104 |                 const cancelButton = page.getByRole("button", { name: /إلغاء|Cancel|Annuleren/ });
  105 |                 await expect(cancelButton).toBeVisible();
  106 |                 await cancelButton.click();
  107 | 
  108 |                 // Modal should close
  109 |                 await expect(page.getByRole("dialog")).not.toBeVisible();
  110 |             });
  111 | 
  112 |             test("shows error state when payment creation fails", async ({ page }) => {
  113 |                 // Intercept the create-checkout API to return an error
  114 |                 await page.route("**/api/payments/create-checkout", (route) => {
  115 |                     return route.fulfill({
  116 |                         status: 400,
  117 |                         contentType: "application/json",
  118 |                         body: JSON.stringify({ success: false, error: "Unknown plan" }),
  119 |                     });
  120 |                 });
  121 | 
  122 |                 await page.goto(`/${locale}/pricing`);
  123 | 
  124 |                 // Select a plan
  125 |                 const vipButton = page.getByRole("button", {
  126 |                     name: /ترقية إلى VIP الذهبية|Upgrade to VIP|Word VIP Lid/,
  127 |                 });
  128 |                 await expect(vipButton).toBeVisible();
  129 |                 await vipButton.click();
  130 | 
  131 |                 await expect(page.getByRole("dialog")).toBeVisible();
  132 | 
  133 |                 // Click Continue - should show error
  134 |                 const continueButton = page.getByRole("button", {
  135 |                     name: /متابعة|Continue|Doorgaan/,
  136 |                 });
  137 |                 await continueButton.click();
  138 | 
  139 |                 // Error message should appear
  140 |                 await expect(page.getByText(/تعذّر إنشاء طلب الدفع|We could not create the payment request|De betaalopdracht kon niet worden aangemaakt/)).toBeVisible();
  141 |             });
  142 | 
  143 |             test("handles payment success callback URL", async ({ page }) => {
  144 |                 // Navigate directly to the success callback URL
  145 |                 await page.goto(`/${locale}/pricing?payment=success`);
  146 | 
  147 |                 // Page should load without errors
  148 |                 await expect(page.locator("body")).toBeVisible();
  149 |                 await expect(page.getByText(/Free Member|Community Member|عضو مسجل|Standaard Lid/)).toBeVisible();
  150 |             });
  151 |         });
  152 |     }
  153 | 
  154 |     test("free member plan is disabled and not selectable", async ({ page }) => {
  155 |         await page.goto("/ar/pricing");
  156 | 
  157 |         const freeButton = page.getByRole("button", { name: /خطتك الحالية|Current Plan|Huidige plan/ });
  158 |         await expect(freeButton).toBeDisabled();
  159 |     });
  160 | 
  161 |     test("VIP plan switches between monthly and yearly billing", async ({ page }) => {
  162 |         await page.goto("/en/pricing");
  163 | 
  164 |         // Initially monthly
  165 |         await expect(page.getByText(/2\.99/)).toBeVisible();
  166 | 
  167 |         // Switch to yearly
  168 |         const yearlyButton = page.getByRole("button", { name: /Yearly| jaarlijks|سنوياً/ });
  169 |         await yearlyButton.click();
  170 | 
  171 |         // Should show yearly price
  172 |         await expect(page.getByText(/29\.00/)).toBeVisible();
  173 |     });
  174 | });
  175 | 
```