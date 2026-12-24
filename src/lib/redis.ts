import { Redis as UpstashRedis } from "@upstash/redis";
import IORedis from "ioredis";
import { logger } from "@/lib/logger";

/**
 * Unified Redis client supporting:
 * - Self-hosted Coolify Redis (`redis://` or `rediss://`) via ioredis
 * - Upstash REST Redis (`https://`) via @upstash/redis
 */

export type RedisClient = UpstashRedis | IORedis;

let redis: RedisClient | null = null;

/** عنوان Redis — نقبل REDIS_URL (الموجود في المشروع) و UPSTASH_REDIS_REST_URL. */
function redisUrl(): string | null {
  const url = (process.env.REDIS_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim();
  return url || null;
}

function redisToken(): string {
  return (process.env.REDIS_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
}

function isStandardRedisUrl(url: string): boolean {
  return url.startsWith("redis://") || url.startsWith("rediss://");
}

/** هل تخزين Redis المشترك مضبوط بشكل صالح؟ */
export function isRedisConfigured(): boolean {
  return getRedisConfigStatus().configured;
}

export interface RedisConfigStatus {
  configured: boolean;
  hasUrl: boolean;
  hasToken: boolean;
  validUrl: boolean;
  reason?: "missing_url" | "missing_token" | "invalid_url" | "insecure_url";
}

/**
 * يُفحص شكل الإعداد دون إنشاء اتصال أو كشف أي سرّ.
 * يدعم `redis://` و `rediss://` (Coolify/VPS الداخلي) و Upstash HTTPS.
 */
export function getRedisConfigStatus(): RedisConfigStatus {
  const rawUrl = redisUrl();
  const token = redisToken();
  const hasUrl = Boolean(rawUrl);
  const hasToken = Boolean(token);

  if (!rawUrl) return { configured: false, hasUrl, hasToken, validUrl: false, reason: "missing_url" };

  if (isStandardRedisUrl(rawUrl)) {
    try {
      const parsed = new URL(rawUrl);
      if (!parsed.hostname) {
        return { configured: false, hasUrl, hasToken, validUrl: false, reason: "invalid_url" };
      }
      return { configured: true, hasUrl, hasToken: true, validUrl: true };
    } catch {
      return { configured: false, hasUrl, hasToken, validUrl: false, reason: "invalid_url" };
    }
  }

  if (!token) return { configured: false, hasUrl, hasToken, validUrl: true, reason: "missing_token" };

  try {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    if (!isHttps && !isLocalHttp) {
      return { configured: false, hasUrl, hasToken, validUrl: false, reason: "insecure_url" };
    }
    if (!parsed.hostname) {
      return { configured: false, hasUrl, hasToken, validUrl: false, reason: "invalid_url" };
    }
    return { configured: true, hasUrl, hasToken, validUrl: true };
  } catch {
    return { configured: false, hasUrl, hasToken, validUrl: false, reason: "invalid_url" };
  }
}

function getRedisClient(): RedisClient | null {
  const status = getRedisConfigStatus();
  if (!status.configured) {
    logger.warn("Redis", `Redis not configured: ${status.reason || "unknown"}`);
    if (status.hasUrl && !status.hasToken && !isStandardRedisUrl(redisUrl() || "")) {
      throw new Error("Redis URL is set but REDIS_TOKEN / UPSTASH_REDIS_REST_TOKEN is missing");
    }
    if (status.reason === "invalid_url" || status.reason === "insecure_url") {
      throw new Error(`Redis configuration is invalid: ${status.reason}`);
    }
    return null;
  }

  const url = redisUrl()!;
  const token = redisToken();

  if (!redis) {
    if (isStandardRedisUrl(url)) {
      redis = new IORedis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
    } else {
      redis = new UpstashRedis({ url, token });
    }
  }

  return redis;
}

/**
 * يصدّر العميل المشترك لبقية الخدمات (rate-limit، cache). يرجّع null إن لم يُضبط.
 */
export function getSharedRedis(): RedisClient | null {
  return getRedisClient();
}

/**
 * Rate limiting helper - fixed window counter
 * @param key - identifier (e.g., user email, IP address)
 * @param limit - max requests
 * @param window - time window in seconds
 */
export async function isRateLimited(
  key: string,
  limit: number = 10,
  window: number = 60
): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false; // Skip if Redis not available

  try {
    const count = await client.incr(`ratelimit:${key}`);

    if (count === 1) {
      await client.expire(`ratelimit:${key}`, window);
    }

    return count > limit;
  } catch (error) {
    logger.error("Redis", "Rate limit error:", error);
    return false; // Fail open
  }
}

/**
 * Cache helper - with TTL
 */
export async function getCache<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const data = await client.get(key);
    return data ? JSON.parse(data as string) : null;
  } catch (error) {
    logger.error("Redis", "Cache get error:", error);
    return null;
  }
}

export async function setCache<T>(
  key: string,
  value: T,
  ttl: number = 3600
): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.setex(key, ttl, JSON.stringify(value));
  } catch (error) {
    logger.error("Redis", "Cache set error:", error);
  }
}

export async function deleteCache(key: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.del(key);
  } catch (error) {
    logger.error("Redis", "Cache delete error:", error);
  }
}

/**
 * Invalidate cache pattern
 */
export async function invalidateCachePattern(pattern: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    const keys = await client.keys(pattern);
    if (keys.length > 0) {
      await client.del(...(keys as string[]));
    }
  } catch (error) {
    logger.error("Redis", "Cache invalidation error:", error);
  }
}

/**
 * API usage tracking
 */
export async function trackApiUsage(userId: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    const today = new Date().toISOString().split("T")[0];
    const key = `api_usage:${userId}:${today}`;
    await client.incr(key);
    await client.expire(key, 86400); // 24 hours
  } catch (error) {
    logger.error("Redis", "API usage tracking error:", error);
  }
}

/**
 * Session management
 */
export async function setSession(
  sessionId: string,
  data: Record<string, any>,
  ttl: number = 86400
): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.setex(`session:${sessionId}`, ttl, JSON.stringify(data));
  } catch (error) {
    logger.error("Redis", "Session set error:", error);
  }
}

export async function getSession(
  sessionId: string
): Promise<Record<string, any> | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const data = await client.get(`session:${sessionId}`);
    return data ? JSON.parse(data as string) : null;
  } catch (error) {
    logger.error("Redis", "Session get error:", error);
    return null;
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.del(`session:${sessionId}`);
  } catch (error) {
    logger.error("Redis", "Session delete error:", error);
  }
}
