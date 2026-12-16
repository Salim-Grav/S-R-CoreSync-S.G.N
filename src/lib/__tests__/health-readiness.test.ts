import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db", () => ({
  prisma: { user: { count: vi.fn(async () => 1) } },
}));
vi.mock("@/lib/redis", () => ({
  isRedisConfigured: vi.fn(),
  getSharedRedis: vi.fn(),
}));
vi.mock("@/lib/facebook-token", () => ({ resolveFacebookPageToken: vi.fn(async () => "") }));

import { isRedisConfigured, getSharedRedis } from "@/lib/redis";
import { GET } from "@/app/api/health/route";

const configured = vi.mocked(isRedisConfigured);
const sharedRedis = vi.mocked(getSharedRedis);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("production health readiness", () => {
  it("fails readiness when Redis is missing in production", async () => {
    configured.mockReturnValue(false);
    const res = await GET(new NextRequest("http://localhost/api/health"));
    const data = await res.json();

    expect(data.status).toBe("degraded");
    expect(data.checks.redis.status).toBe("error");
    expect(data.rateLimit).toEqual({ store: "memory", configured: false });
  });

  it("reports the shared Redis store after a successful ping", async () => {
    configured.mockReturnValue(true);
    sharedRedis.mockReturnValue({ ping: vi.fn(async () => "PONG") } as any);
    const res = await GET(new NextRequest("http://localhost/api/health"));
    const data = await res.json();

    expect(data.status).toBe("ok");
    expect(data.checks.redis.status).toBe("ok");
    expect(data.rateLimit).toEqual({ store: "redis", configured: true });
  });

  it("degrades readiness when Redis is configured but unreachable", async () => {
    configured.mockReturnValue(true);
    sharedRedis.mockReturnValue({ ping: vi.fn(async () => { throw new Error("down"); }) } as any);
    const res = await GET(new NextRequest("http://localhost/api/health"));
    const data = await res.json();

    expect(data.status).toBe("degraded");
    expect(data.checks.redis.status).toBe("error");
    expect(data.rateLimit).toEqual({ store: "memory", configured: true });
  });
});
