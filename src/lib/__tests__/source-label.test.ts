import { describe, expect, it } from "vitest";
import { localizeSourceLabel } from "../source-label";

describe("source label locale isolation", () => {
  it("localizes known Arabic source brands in English and Dutch", () => {
    expect(localizeSourceLabel("سانا", "en")).toBe("SANA");
    expect(localizeSourceLabel("سانا", "nl")).toBe("SANA");
    expect(localizeSourceLabel("تلفزيون سوريا", "en")).toBe("Syria TV");
    expect(localizeSourceLabel("تلفزيون سوريا", "nl")).toBe("Syria TV");
  });

  it("keeps Arabic labels in the Arabic locale", () => {
    expect(localizeSourceLabel("سانا", "ar")).toBe("سانا");
    expect(localizeSourceLabel("تلفزيون سوريا", "ar")).toBe("تلفزيون سوريا");
  });

  it("never leaks an unknown Arabic label into a Latin locale", () => {
    expect(localizeSourceLabel("مصدر غير معروف", "en")).toBe("SGN");
    expect(localizeSourceLabel("مصدر غير معروف", "nl")).toBe("SGN");
  });

  it("preserves neutral international brands and handles empty values", () => {
    expect(localizeSourceLabel("NOS Nieuws", "nl")).toBe("NOS Nieuws");
    expect(localizeSourceLabel("Euronews", "en")).toBe("Euronews");
    expect(localizeSourceLabel(null, "ar")).toBeNull();
    expect(localizeSourceLabel("   ", "en")).toBeNull();
  });
});
