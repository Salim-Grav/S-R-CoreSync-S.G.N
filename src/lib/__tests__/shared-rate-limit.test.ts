import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * سبب هذه الاختبارات: بند ١ في Plan 2 — حدّ معدّل مشترك بين نسخ Serverless.
 * يجب أن يعمل بذاكرة محلية بلا Redis، ويستخدم Redis إن وُجد،
 * ويرفض عند فشل Redis فقط حين `failClosed: true`. لا توجد حالة تفشل صامتاً مفتوحة.
 */

const redisMock = {
  incr: vi.fn(),
  expire: vi.fn(),
  pttl: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
};

let redisAvailable = false;
let redisError: Error | null = null;

vi.mock("@/lib/redis", () => ({
  getSharedRedis: () => (redisAvailable ? redisMock : null),
}));

import { createSharedRateLimiter } from "../rate-limit";

beforeEach(() => {
  vi.clearAllMocks();
  redisAvailable = false;
  redisError = null;
  redisMock.incr.mockImplementation(async () => {
    if (redisError) throw redisError;
    return 1;
  });
  redisMock.expire.mockResolvedValue(1);
  redisMock.pttl.mockResolvedValue(1000);
});

describe("createSharedRateLimiter — ذاكرة محلية (بلا Redis)", () => {
  it("يعدّ داخلياً ويرفض بعد الحدّ", async () => {
    const limiter = createSharedRateLimiter({ maxRequests: 2, windowMs: 60_000, name: `mem-${Date.now()}` });
    const key = "k";
    expect(await limiter.isLimited(key)).toBe(false);
    expect(await limiter.isLimited(key)).toBe(false);
    expect(await limiter.isLimited(key)).toBe(true);
    expect(redisMock.incr).not.toHaveBeenCalled();
  });
});

describe("createSharedRateLimiter — Redis مشترك", () => {
  it("يزيد العدّاد في Redis ويضبط expire عند أول طلب فقط", async () => {
    redisAvailable = true;
    let count = 0;
    redisMock.incr.mockImplementation(async () => {
      count += 1;
      return count;
    });
    const limiter = createSharedRateLimiter({ maxRequests: 2, windowMs: 120_000, name: "redis-a" });
    expect(await limiter.isLimited("ip1")).toBe(false); // count=1
    expect(redisMock.expire).toHaveBeenCalledWith("ratelimit:redis-a:ip1", 120);
    expect(await limiter.isLimited("ip1")).toBe(false); // count=2
    expect(redisMock.expire).toHaveBeenCalledTimes(1);
    expect(await limiter.isLimited("ip1")).toBe(true); // count=3 > max
  });

  it("namespaces العدّادات بالاسم والمفتاح", async () => {
    redisAvailable = true;
    redisMock.incr.mockResolvedValue(1);
    const limiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 60_000, name: "ns-test" });
    await limiter.isLimited("user-1");
    expect(redisMock.incr).toHaveBeenCalledWith("ratelimit:ns-test:user-1");
  });

  it("reset يحذف من Redis", async () => {
    redisAvailable = true;
    const limiter = createSharedRateLimiter({ maxRequests: 1, windowMs: 60_000, name: "reset-test" });
    await limiter.reset("k");
    expect(redisMock.del).toHaveBeenCalledWith("ratelimit:reset-test:k");
  });
});

describe("createSharedRateLimiter — فشل Redis", () => {
  it("failClosed=true → يرفض الطلب", async () => {
    redisAvailable = true;
    redisMock.incr.mockRejectedValue(new Error("redis down"));
    const limiter = createSharedRateLimiter({ maxRequests: 100, windowMs: 60_000, name: "fc", failClosed: true });
    expect(await limiter.isLimited("k")).toBe(true);
  });

  it("failClosed=false → يعود للذاكرة المحلية (مسموح)", async () => {
    redisAvailable = true;
    redisMock.incr.mockRejectedValue(new Error("redis down"));
    const limiter = createSharedRateLimiter({ maxRequests: 100, windowMs: 60_000, name: `fo-${Date.now()}`, failClosed: false });
    expect(await limiter.isLimited("k")).toBe(false);
  });
});
