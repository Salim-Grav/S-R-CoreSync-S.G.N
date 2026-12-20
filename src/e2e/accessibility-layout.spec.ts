import { test, expect } from "@playwright/test";

test.describe("Accessibility & Layout Audit (Mobile & Desktop)", () => {
    const routes = ["/ar", "/ar/news", "/ar/events", "/en", "/nl", "/ar/dashboard/v2/vault"];

    for (const route of routes) {
        test(`Layout & Overflow check for ${route} on mobile viewport (375x667)`, async ({ page }) => {
            // Set mobile viewport
            await page.setViewportSize({ width: 375, height: 667 });
            await page.goto(route, { waitUntil: "domcontentloaded" });

            // Check horizontal overflow (body or document width exceeding viewport)
            const hasHorizontalOverflow = await page.evaluate(() => {
                return document.documentElement.scrollWidth > document.documentElement.clientWidth;
            });

            // We expect no horizontal layout breaking overflow on mobile
            expect(hasHorizontalOverflow, `Route ${route} has horizontal scroll/overflow on mobile viewport`).toBeFalsy();
        });

        test(`Basic Accessibility check for ${route}`, async ({ page }) => {
            await page.setViewportSize({ width: 375, height: 667 });
            await page.goto(route, { waitUntil: "domcontentloaded" });

            // Check that main landmarks or body exist and have basic accessibility structure
            const bodyVisible = await page.locator("body").isVisible();
            expect(bodyVisible).toBeTruthy();

            // Check that interactive elements (buttons, links) have accessible names or aria-labels/text
            const interactiveWithoutName = await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll("button, a"));
                return buttons.filter((el) => {
                    const text = el.textContent?.trim();
                    const ariaLabel = el.getAttribute("aria-label");
                    const title = el.getAttribute("title");
                    const hasImgAlt = el.querySelector("img[alt]") !== null;
                    return !text && !ariaLabel && !title && !hasImgAlt;
                }).length;
            });

            // Just a soft guard or expect it to be low/zero
            expect(interactiveWithoutName).toBeLessThan(10);
        });
    }
});

function querySelectorAll(selector: string) {
    return document.querySelectorAll(selector);
}
