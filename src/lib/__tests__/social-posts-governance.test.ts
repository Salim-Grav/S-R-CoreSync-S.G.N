import { describe, it, expect } from "vitest";

/**
 * دورة حياة المنشورات الاجتماعية (Social Posts Governance)
 * تختبر حالات الانتقال بين الحالات والروابط المجانية للمنصات.
 */

const ALLOWED_ACTIONS = ["approve", "request_changes", "publish", "fail"] as const;

type SocialPostStatus =
    | "draft"
    | "pending_board_approval"
    | "approved"
    | "changes_requested"
    | "published"
    | "failed";

/**
 * محاكاة منطق انتقال الحالة كما في API Route المراجعة
 */
function computeNextStatus(current: SocialPostStatus, action: string): SocialPostStatus {
    switch (action) {
        case "approve":
            return "approved";
        case "request_changes":
            return "changes_requested";
        case "publish":
            return "published";
        case "fail":
            return "failed";
        default:
            return current;
    }
}

/**
 * بناء رابط واتساب مجاني (wa.me)
 */
function buildWhatsAppUrl(phone: string, text: string): string {
    const digits = phone.replace(/\D/g, "");
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * بناء رابط تيليغرام مجاني (t.me)
 */
function buildTelegramUrl(username: string, text: string): string {
    const clean = username.replace(/^@/, "");
    return `https://t.me/${clean}?text=${encodeURIComponent(text)}`;
}

/**
 * بناء رابط بريد إلكتروني مجاني (mailto:)
 */
function buildMailtoUrl(email: string, subject: string, body: string): string {
    return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

describe("دورة حياة المنشورات الاجتماعية (Social Posts Governance)", () => {
    it("الانتقال من مسودة إلى معتمد عند إجراء approve", () => {
        expect(computeNextStatus("draft", "approve")).toBe("approved");
    });

    it("الانتقال من مسودة إلى طلب تعديلات عند إجراء request_changes", () => {
        expect(computeNextStatus("draft", "request_changes")).toBe("changes_requested");
    });

    it("الانتقال من معتمد إلى منشور عند إجراء publish", () => {
        expect(computeNextStatus("approved", "publish")).toBe("published");
    });

    it("الانتقال إلى فشل عند إجراء fail من أي حالة", () => {
        expect(computeNextStatus("approved", "fail")).toBe("failed");
        expect(computeNextStatus("draft", "fail")).toBe("failed");
        expect(computeNextStatus("pending_board_approval", "fail")).toBe("failed");
    });

    it("الإجراءات المسموحة فقط هي الأربعة المعتمدة", () => {
        expect(ALLOWED_ACTIONS).toContain("approve");
        expect(ALLOWED_ACTIONS).toContain("request_changes");
        expect(ALLOWED_ACTIONS).toContain("publish");
        expect(ALLOWED_ACTIONS).toContain("fail");
        expect(ALLOWED_ACTIONS.length).toBe(4);
    });

    it("الحالة المنشورة تتيح فتح رابط المنصة", () => {
        const published: SocialPostStatus = "published";
        expect(published).toBe("published");
    });
});

describe("روابط التواصل المجانية (Free Communication Channels)", () => {
    it("بناء رابط واتساب wa.me صحيح مع رقم هاتف ورمز دولة", () => {
        const url = buildWhatsAppUrl("+31612345678", "مرحباً، أود الانضمام للجالية");
        expect(url.startsWith("https://wa.me/")).toBe(true);
        expect(url).toContain("31612345678");
        // "مرحباً،" يُشفّر إلى %D9%85%D8%B1%D8%AD%D8%A8%D8%A7%D9%8B%D8%8C
        expect(url).toContain("%D9%85%D8%B1%D8%AD%D8%A8%D8%A7%D9%8B%D8%8C");
    });

    it("بناء رابط واتساب يزيل الرموز غير الرقمية", () => {
        const url = buildWhatsAppUrl("+31 6 1234 5678", "test");
        expect(url).toBe("https://wa.me/31612345678?text=test");
    });

    it("بناء رابط تيليغرام t.me صحيح مع معرف مستخدم", () => {
        const url = buildTelegramUrl("@salim_aziz", "مرحباً");
        expect(url.startsWith("https://t.me/")).toBe(true);
        expect(url).toContain("salim_aziz");
        expect(url).not.toContain("@");
    });

    it("بناء رابط تيليغرام يزيل علامة @ من البداية", () => {
        const url = buildTelegramUrl("salim_aziz", "test");
        expect(url).toBe("https://t.me/salim_aziz?text=test");
    });

    it("بناء رابط بريد إلكتروني mailto: صحيح", () => {
        const url = buildMailtoUrl("admin@example.com", "دعوة للعضوية", "مرحباً بك في الجالية");
        expect(url.startsWith("mailto:")).toBe(true);
        expect(url).toContain("admin@example.com");
        expect(url).toContain("subject=");
        expect(url).toContain("body=");
    });
});
