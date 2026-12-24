import { logger } from "@/lib/logger";

// إضافة سجلات للتحقق من عمل الـ rate-limiter
export function logRateLimit(name: string, key: string, limited: boolean) {
  if (limited) {
    logger.warn("RateLimit", `Request limited for limiter "${name}" on key "${key}"`);
  } else {
    logger.info("RateLimit", `Request allowed for limiter "${name}" on key "${key}"`);
  }
}

interface WindowEntry {
  count: number;
  resetAt: number;
}

const stores = new Map<string, Map<string, WindowEntry>>();

export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  name?: string;
}) {
  const { maxRequests, windowMs, name = "default" } = options;

  if (!stores.has(name)) {
    stores.set(name, new Map());
  }

  const store = stores.get(name)!;

  function cleanup() {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now > entry.resetAt) {
        store.delete(key);
      }
    }
  }

  function isLimited(key: string): boolean {
    const now = Date.now();
    const entry = store.get(key);

    if (!entry || now > entry.resetAt) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      logRateLimit(name, key, false);
      return false;
    }

    if (entry.count >= maxRequests) {
      logRateLimit(name, key, true);
      return true;
    }

    entry.count++;
    logRateLimit(name, key, false);
    return false;
  }

  function getRemaining(key: string): number {
    const now = Date.now();
    const entry = store.get(key);
    if (!entry || now > entry.resetAt) return maxRequests;
    return Math.max(0, maxRequests - entry.count);
  }

  function getResetTime(key: string): number {
    const entry = store.get(key);
    return entry?.resetAt ?? Date.now();
  }

  function reset(key: string): void {
    store.delete(key);
  }

  function resetAll(): void {
    store.clear();
  }

  setInterval(cleanup, Math.min(windowMs, 60_000));

  return { isLimited, getRemaining, getResetTime, reset, resetAll };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;

/* ═══════════════════════════════════════════════════════════════════════════
 * حدّ معدّل مشترك (Upstash Redis) — يعمل عبر نسخ Serverless المتعددة.
 *
 * السلوك:
 * - إن لم يُضبط Redis (REDIS_URL/UPSTASH_REDIS_REST_URL) → ذاكرة داخلية لكل
 *   نسخة (سلوك اليوم) بلا رفض. الخدمة لا تتوقف لأن Redis غير مضبوط.
 * - إن كان Redis مضبوطاً → العدّادات في Redis مشتركة بين كل النسخ، وأي خطأ
 *   في Redis → **fail-closed** (يُرفض الطلب) عند `failClosed: true`،
 *   وإلا يُعاد للذاكرة المحلية (fail-open مع التسجيل).
 * - `name` يساحة العدّادات بين المسارات فلا تختلط معدّلات مختلفة.
 * ═════════════════════════════════════════════════════════════════════════ */

export interface SharedRateLimiterOptions {
  maxRequests: number;
  windowMs: number;
  name?: string;
  /** عند فشل Redis (وهو مضبوط) رفض الطلب بدل السماح. */
  failClosed?: boolean;
}

export interface SharedRateLimiter {
  isLimited(key: string): Promise<boolean>;
  getRemaining(key: string): Promise<number>;
  getResetTime(key: string): Promise<number>;
  reset(key: string): Promise<void>;
}

export function createSharedRateLimiter(options: SharedRateLimiterOptions): SharedRateLimiter {
  const { maxRequests, windowMs, name = "shared", failClosed = false } = options;
  const memoryFallback = createRateLimiter({ maxRequests, windowMs, name });
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const redisKey = (key: string) => `ratelimit:${name}:${key}`;

  async function getRedis() {
    try {
      const { getSharedRedis } = await import("@/lib/redis");
      return getSharedRedis();
    } catch {
      return null;
    }
  }

  async function isLimited(key: string): Promise<boolean> {
    const redis = await getRedis();
    if (!redis) {
      logger.info("RateLimit", `Using memory fallback for limiter "${name}"`);
      return memoryFallback.isLimited(key);
    }

    try {
      const rKey = redisKey(key);
      const count = await redis.incr(rKey);
      if (count === 1) await redis.expire(rKey, windowSeconds);
      const limited = count > maxRequests;
      logRateLimit(name, key, limited);
      return limited;
    } catch (error) {
      logger.error("RateLimit", `Redis error in limiter "${name}":`, error);
      if (failClosed) return true; // fail-closed
      return memoryFallback.isLimited(key); // fail-open + محلي
    }
  }

  async function getRemaining(key: string): Promise<number> {
    try {
      const redis = await getRedis();
      if (redis) {
        const raw = await (redis as { get: (k: string) => Promise<unknown> }).get(redisKey(key));
        const count = Number(raw ?? 0) || 0;
        return Math.max(0, maxRequests - count);
      }
    } catch {
      /* نرجع للذاكرة */
    }
    return memoryFallback.getRemaining(key);
  }

  async function getResetTime(key: string): Promise<number> {
    try {
      const redis = await getRedis();
      if (redis) {
        const pttl = await redis.pttl(redisKey(key));
        if (typeof pttl === "number" && pttl > 0) return Date.now() + pttl;
      }
    } catch {
      /* نرجع للذاكرة */
    }
    return memoryFallback.getResetTime(key);
  }

  async function reset(key: string): Promise<void> {
    try {
      const redis = await getRedis();
      if (redis) await redis.del(redisKey(key));
    } catch {
      /* تجاهل */
    }
    memoryFallback.reset(key);
  }

  return { isLimited, getRemaining, getResetTime, reset };
}
