import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * سبب هذه الاختبارات: بند ١ في Plan 2 — حدّ معدّل مشترك بين نسخ Serverless.
 * يجب أن يعمل بذاكرة محلية بلا Redis، ويستخدم Redis إن وُجد،
 * ويرفض عند فشل Redis فقط حين `failClosed: true`. لا توجد حالة تفشل صامتاً مفتوحة.
 *
 * S-03: يضيف هذا الملف تحققًا من كل حدود `endpointLimiters` (subscribe / volunteer /
 * chat send / jobs / directory / القراءات العامة): كل حدّ يرفض الطلب (maxRequests+1) → 429.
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
import { ENDPOINT_RATE_LIMITS, endpointLimiters, type EndpointLimitName } from "../endpoint-limits";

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

describe("endpointLimiters — حدود مسارات S-03 (429 بعد العتبة)", () => {
  const names = Object.keys(ENDPOINT_RATE_LIMITS) as EndpointLimitName[];

  it("تعريفات السياسات: العتبات والنوافذ وfailClosed", () => {
    expect(names).toEqual([
      "subscribe",
      "volunteer",
      "volunteerEmail",
      "chatSend",
      "chatSendDaily",
      "jobsCreateDaily",
      "jobsCreateIp",
      "directoryRead",
      "publicUserRead",
      "surveyResults",
      "publicStats",
      "mobileNews",
    ]);
    // العتبات المطلوبة في التقرير/اختبار القبول
    expect(ENDPOINT_RATE_LIMITS.subscribe.maxRequests).toBe(10);
    expect(ENDPOINT_RATE_LIMITS.volunteer.maxRequests).toBe(5);
    expect(ENDPOINT_RATE_LIMITS.chatSend.maxRequests).toBe(30);
    expect(ENDPOINT_RATE_LIMITS.chatSend.windowMs).toBe(60_000);
    expect(ENDPOINT_RATE_LIMITS.jobsCreateDaily.maxRequests).toBe(3);
    expect(ENDPOINT_RATE_LIMITS.jobsCreateDaily.windowMs).toBe(24 * 60 * 60_000);
    expect(ENDPOINT_RATE_LIMITS.directoryRead.maxRequests).toBe(60);
    expect(ENDPOINT_RATE_LIMITS.publicUserRead.maxRequests).toBe(120);
    expect(ENDPOINT_RATE_LIMITS.mobileNews.maxRequests).toBe(120);
    expect(ENDPOINT_RATE_LIMITS.surveyResults.maxRequests).toBe(60);
    expect(ENDPOINT_RATE_LIMITS.publicStats.maxRequests).toBe(60);
    expect(ENDPOINT_RATE_LIMITS.volunteerEmail.maxRequests).toBe(3);
    // failClosed: المسارات الحساسة للإساءة only
    for (const name of ["subscribe", "volunteer", "volunteerEmail", "chatSend", "chatSendDaily", "jobsCreateDaily", "jobsCreateIp", "directoryRead"] as const) {
      expect(ENDPOINT_RATE_LIMITS[name].failClosed).toBe(true);
    }
    for (const name of ["publicUserRead", "surveyResults", "publicStats", "mobileNews"] as const) {
      expect(ENDPOINT_RATE_LIMITS[name].failClosed).toBe(false);
    }
  });

  it("كل حدّ يسمح بعدد maxRequests ثم يرفض الطلب التالي (ذاكرة محلية)", async () => {
    for (const name of names) {
      const policy = ENDPOINT_RATE_LIMITS[name];
      const key = `probe-${name}-${Date.now()}`;
      for (let i = 0; i < policy.maxRequests; i++) {
        expect(await endpointLimiters[name].isLimited(key)).toBe(false);
      }
      expect(await endpointLimiters[name].isLimited(key)).toBe(true);
    }
  });

  it("مع Redis مشترك: العدّاد يعيش في ratelimit:ep-<name>:<key> والرفض عند العتبة", async () => {
    redisAvailable = true;
    const counts = new Map<string, number>();
    redisMock.incr.mockImplementation(async (k: string) => {
      const next = (counts.get(k) ?? 0) + 1;
      counts.set(k, next);
      return next;
    });
    const key = "shared-ip-1";
    const max = ENDPOINT_RATE_LIMITS.subscribe.maxRequests;
    for (let i = 0; i < max; i++) {
      expect(await endpointLimiters.subscribe.isLimited(key)).toBe(false);
    }
    expect(await endpointLimiters.subscribe.isLimited(key)).toBe(true);
    expect(redisMock.incr).toHaveBeenCalledWith("ratelimit:ep-subscribe:shared-ip-1");
    expect(redisMock.expire).toHaveBeenCalledWith("ratelimit:ep-subscribe:shared-ip-1", 600);
  });

  it("عند فشل Redis: حدود failClosed ترفض، والقراءات الاستعراضية تعود للذاكرة المحلية", async () => {
    redisAvailable = true;
    redisMock.incr.mockRejectedValue(new Error("redis down"));
    for (const name of ["subscribe", "volunteer", "chatSend", "jobsCreateDaily", "directoryRead"] as const) {
      expect(await endpointLimiters[name].isLimited(`fc-${name}`)).toBe(true);
    }
    expect(await endpointLimiters.publicStats.isLimited(`fo-${Date.now()}`)).toBe(false);
    expect(await endpointLimiters.mobileNews.isLimited(`fo-news-${Date.now()}`)).toBe(false);
  });
});
