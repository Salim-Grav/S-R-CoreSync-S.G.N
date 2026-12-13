import { describe, it, expect } from "vitest";
import {
  sourceEmailTrust,
  shouldAutoLink,
  allowUnverifiedAutoLink,
  type EmailTrust,
} from "@/lib/email-trust";

describe("sourceEmailTrust — هل أثبت المزوّد ملكية البريد؟", () => {
  it("Google: email_verified=true → verified", () => {
    expect(sourceEmailTrust({ provider: "google", profile: { email_verified: true } })).toBe("verified");
  });

  it("Google: email_verified=false → unverified (لا ربط)", () => {
    expect(sourceEmailTrust({ provider: "google", profile: { email_verified: false } })).toBe("unverified");
  });

  it("Google: بلا علم توثيق → unknown (الغياب ليس إثباتاً)", () => {
    expect(sourceEmailTrust({ provider: "google", profile: { email: "x@example.com" } })).toBe("unknown");
    expect(sourceEmailTrust({ provider: "google" })).toBe("unknown");
  });

  it("Apple: email_verified='true' → verified", () => {
    expect(sourceEmailTrust({ provider: "apple", profile: { email_verified: "true" } })).toBe("verified");
  });

  it("Facebook وAzure AD: بريدهما موثّق بتصميم المزوّد", () => {
    expect(sourceEmailTrust({ provider: "facebook", profile: { email: "x@example.com" } })).toBe("verified");
    expect(sourceEmailTrust({ provider: "azure-ad", profile: { email: "x@example.com" } })).toBe("verified");
  });

  it("Facebook: تصريح صريح بعدم التوثيق يُصدَّق", () => {
    expect(sourceEmailTrust({ provider: "facebook", profile: { email_verified: false } })).toBe("unverified");
  });

  it("credentials وأي مزوّد غير معروف → unknown", () => {
    expect(sourceEmailTrust({ provider: "credentials", profile: {} })).toBe("unknown");
    expect(sourceEmailTrust({ provider: undefined, profile: {} })).toBe("unknown");
    expect(sourceEmailTrust({ provider: "saml", profile: {} })).toBe("unknown");
  });
});

describe("shouldAutoLink — بوابة الربط التلقائي", () => {
  const cases: Array<[EmailTrust, boolean]> = [
    ["verified", true],
    ["unverified", false],
    ["unknown", false],
  ];

  it.each(cases)("trust=%s → %s", (trust, expected) => {
    expect(shouldAutoLink({ trust })).toBe(expected);
  });

  it("مخرج الطوارئ يسمح بالكل عند تفعيله", () => {
    expect(shouldAutoLink({ trust: "unknown", allowUnverified: true })).toBe(true);
    expect(shouldAutoLink({ trust: "unverified", allowUnverified: true })).toBe(true);
  });
});

describe("allowUnverifiedAutoLink — قراءة المتغيّر", () => {
  it("مغلق افتراضياً", () => {
    expect(allowUnverifiedAutoLink({})).toBe(false);
    expect(allowUnverifiedAutoLink({ AUTOLINK_ALLOW_UNVERIFIED: "" })).toBe(false);
    expect(allowUnverifiedAutoLink({ AUTOLINK_ALLOW_UNVERIFIED: "0" })).toBe(false);
    expect(allowUnverifiedAutoLink({ AUTOLINK_ALLOW_UNVERIFIED: "no" })).toBe(false);
  });

  it.each([["1"], ["true"], ["TRUE"], [" yes "]])("يفتح عند القيمة %s", (value) => {
    expect(allowUnverifiedAutoLink({ AUTOLINK_ALLOW_UNVERIFIED: value })).toBe(true);
  });
});
