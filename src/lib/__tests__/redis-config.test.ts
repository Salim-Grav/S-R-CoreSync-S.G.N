import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getRedisConfigStatus, isRedisConfigured } from "../redis";

const keys = [
  "REDIS_URL",
  "REDIS_TOKEN",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
] as const;
const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

beforeEach(() => {
  for (const key of keys) delete process.env[key];
});

afterEach(() => {
  for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("Redis production configuration guard", () => {
  it("is not configured when the URL is missing", () => {
    expect(getRedisConfigStatus()).toMatchObject({ configured: false, reason: "missing_url" });
    expect(isRedisConfigured()).toBe(false);
  });

  it("rejects a URL without a token instead of creating a broken client", () => {
    process.env.REDIS_URL = "https://example.upstash.io";
    expect(getRedisConfigStatus()).toMatchObject({ configured: false, reason: "missing_token" });
    expect(isRedisConfigured()).toBe(false);
  });

  it("rejects malformed and non-HTTPS production URLs", () => {
    process.env.REDIS_URL = "not-a-url";
    process.env.REDIS_TOKEN = "token";
    expect(getRedisConfigStatus()).toMatchObject({ configured: false, reason: "invalid_url" });

    process.env.REDIS_URL = "http://example.upstash.io";
    expect(getRedisConfigStatus()).toMatchObject({ configured: false, reason: "insecure_url" });
  });

  it("accepts a complete Upstash HTTPS configuration", () => {
    process.env.REDIS_URL = "https://example.upstash.io";
    process.env.REDIS_TOKEN = "token";
    expect(getRedisConfigStatus()).toMatchObject({ configured: true, hasUrl: true, hasToken: true, validUrl: true });
    expect(isRedisConfigured()).toBe(true);
  });

  it("accepts the UPSTASH aliases and local HTTP only for localhost", () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    expect(isRedisConfigured()).toBe(true);

    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.REDIS_URL = "http://localhost:6379";
    process.env.REDIS_TOKEN = "token";
    expect(isRedisConfigured()).toBe(true);
  });
});
