import { describe, it, expect } from "vitest";
import { toStandardNumbers, formatDate, formatTime } from "../date";

describe("toStandardNumbers — توحيد الأرقام للغات غير العربية (en / nl)", () => {
  it("converts Eastern Arabic-Indic (٠-٩) and Extended (۰-۹) digits to 0-9", () => {
    expect(toStandardNumbers("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toStandardNumbers("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toStandardNumbers("Date: ١٣/١٢/٢٠٢٦ — Total: ٤٨")).toBe("Date: 13/12/2026 — Total: 48");
  });

  it("handles null, undefined, and numbers safely", () => {
    expect(toStandardNumbers(null)).toBe("");
    expect(toStandardNumbers(undefined)).toBe("");
    expect(toStandardNumbers(2026)).toBe("2026");
  });

  it("forces standard Western digits (0-9) in all locales including ar", () => {
    const sample = new Date("2026-12-13T12:30:00Z");
    const arDate = formatDate(sample, "ar");
    const enDate = formatDate(sample, "en");
    const nlDate = formatDate(sample, "nl");

    expect(/[٠-٩]/.test(arDate)).toBe(false);
    expect(/[٠-٩]/.test(enDate)).toBe(false);
    expect(/[٠-٩]/.test(nlDate)).toBe(false);
    expect(/[0-9]/.test(arDate)).toBe(true);
    expect(/[0-9]/.test(enDate)).toBe(true);
    expect(/[0-9]/.test(nlDate)).toBe(true);

    const arTime = formatTime(sample, "ar");
    const enTime = formatTime(sample, "en");
    const nlTime = formatTime(sample, "nl");

    expect(/[٠-٩]/.test(arTime)).toBe(false);
    expect(/[٠-٩]/.test(enTime)).toBe(false);
    expect(/[٠-٩]/.test(nlTime)).toBe(false);
    expect(/[0-9]/.test(arTime)).toBe(true);
    expect(/[0-9]/.test(enTime)).toBe(true);
    expect(/[0-9]/.test(nlTime)).toBe(true);
  });
});
