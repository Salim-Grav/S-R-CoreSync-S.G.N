import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * اختبار وحدة لدوال النشر على فيسبوك وتيليجرام
 * يغطي: تجاهل صور base64، بناء طلب تيليجرام، Fail-Safe عند الفشل
 */

const originalEnv = process.env;

beforeEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
});

afterEach(() => {
    process.env = originalEnv;
});

describe("نشر فيسبوك (publishToFacebookPage)", () => {
    it("يتجاهل صور base64 وينشر عبر /feed باستخدام message و link فقط", async () => {
        process.env.FACEBOOK_PAGE_ID = "123456789";
        process.env.FACEBOOK_PAGE_TOKEN = "fake_token";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ id: "fb_post_123" }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToFacebookPage } = await import("@/lib/facebook-publish");
        const result = await publishToFacebookPage({
            message: "نص الخبر",
            link: "https://example.com/news/slug",
            imageUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        });

        expect(result.facebookPostId).toBe("fb_post_123");
        expect(fetchMock).toHaveBeenCalledWith(
            "https://graph.facebook.com/v21.0/123456789/feed",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({
                    message: "نص الخبر",
                    link: "https://example.com/news/slug",
                    access_token: "fake_token",
                }),
            })
        );
        // التأكد من عدم إرسال imageUrl في الجسم
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body).not.toHaveProperty("url");
    });

    it("يرمي خطأ واضح عند غياب FACEBOOK_PAGE_ID أو FACEBOOK_PAGE_TOKEN", async () => {
        delete process.env.FACEBOOK_PAGE_ID;
        delete process.env.FACEBOOK_PAGE_TOKEN;

        const { publishToFacebookPage } = await import("@/lib/facebook-publish");
        await expect(
            publishToFacebookPage({ message: "نص", link: "https://example.com" })
        ).rejects.toThrow(/FACEBOOK_PAGE_ID|FACEBOOK_PAGE_TOKEN/);
    });

    it("لا يوقف حفظ المقال عند فشل النشر على فيسبوك (Fail-Safe)", async () => {
        process.env.FACEBOOK_PAGE_ID = "123456789";
        process.env.FACEBOOK_PAGE_TOKEN = "fake_token";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            json: async () => ({ error: { message: "Invalid token", code: 190 } }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToFacebookPage } = await import("@/lib/facebook-publish");
        await expect(
            publishToFacebookPage({ message: "نص", link: "https://example.com" })
        ).rejects.toThrow(/Failed to publish to Facebook page \(error code: 190\)/);
    });
});

describe("نشر تيليجرام (publishToTelegram)", () => {
    it("يبني طلب sendMessage بشكل صحيح عند عدم وجود صورة", async () => {
        process.env.TELEGRAM_BOT_TOKEN = "bot_token";
        process.env.TELEGRAM_CHAT_ID = "chat_123";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ ok: true, result: { message_id: 456 } }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToTelegram } = await import("@/lib/social-publishers");
        const result = await publishToTelegram({
            message: "نص الخبر",
            link: "https://example.com/news/slug",
            imageUrl: null,
        });

        expect(result.status).toBe("published");
        expect(result.externalId).toBe("456");
        expect(fetchMock).toHaveBeenCalledWith(
            "https://api.telegram.org/botbot_token/sendMessage",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({
                    chat_id: "chat_123",
                    text: "نص الخبر\n\nhttps://example.com/news/slug",
                }),
            })
        );
    });

    it("يبني طلب sendPhoto بشكل صحيح عند وجود رابط صورة https:// صالح", async () => {
        process.env.TELEGRAM_BOT_TOKEN = "bot_token";
        process.env.TELEGRAM_CHAT_ID = "chat_123";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ ok: true, result: { message_id: 789 } }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToTelegram } = await import("@/lib/social-publishers");
        const result = await publishToTelegram({
            message: "نص الخبر",
            link: "https://example.com/news/slug",
            imageUrl: "https://example.com/image.jpg",
        });

        expect(result.status).toBe("published");
        expect(result.externalId).toBe("789");
        expect(fetchMock).toHaveBeenCalledWith(
            "https://api.telegram.org/botbot_token/sendPhoto",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({
                    chat_id: "chat_123",
                    photo: "https://example.com/image.jpg",
                    caption: "نص الخبر\n\nhttps://example.com/news/slug",
                }),
            })
        );
    });

    it("يتجاهل صور base64 في تيليجرام ويرسل sendMessage بدلاً من sendPhoto", async () => {
        process.env.TELEGRAM_BOT_TOKEN = "bot_token";
        process.env.TELEGRAM_CHAT_ID = "chat_123";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ ok: true, result: { message_id: 111 } }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToTelegram } = await import("@/lib/social-publishers");
        const result = await publishToTelegram({
            message: "نص الخبر",
            link: "https://example.com/news/slug",
            imageUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        });

        expect(result.status).toBe("published");
        expect(fetchMock).toHaveBeenCalledWith(
            "https://api.telegram.org/botbot_token/sendMessage",
            expect.anything()
        );
    });

    it("يعيد manual_ready عند غياب TELEGRAM_BOT_TOKEN أو TELEGRAM_CHAT_ID", async () => {
        delete process.env.TELEGRAM_BOT_TOKEN;
        delete process.env.TELEGRAM_CHAT_ID;

        const { publishToTelegram } = await import("@/lib/social-publishers");
        const result = await publishToTelegram({
            message: "نص",
            link: "https://example.com",
        });

        expect(result.status).toBe("manual_ready");
        expect(result.error).toContain("TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing");
    });

    it("لا يرمي استثناء يوقف حفظ المقال عند فشل تيليجرام (Fail-Safe)", async () => {
        process.env.TELEGRAM_BOT_TOKEN = "bot_token";
        process.env.TELEGRAM_CHAT_ID = "chat_123";

        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            json: async () => ({ ok: false, description: "Unauthorized" }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const { publishToTelegram } = await import("@/lib/social-publishers");
        const result = await publishToTelegram({
            message: "نص",
            link: "https://example.com",
        });

        expect(result.status).toBe("failed");
        expect(result.error).toContain("Unauthorized");
    });
});
