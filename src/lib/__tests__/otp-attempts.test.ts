import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: { appSetting: { findUnique: vi.fn(), upsert: vi.fn(), delete: vi.fn() } },
}));

import { prisma } from "@/lib/db";
import {
  MAX_FAILED_ATTEMPTS,
  attemptsKeyFor,
  clearFailedAttempts,
  readFailedAttempts,
  writeFailedAttempts,
} from "../otp-attempts";

const findUnique = vi.mocked((prisma as any).appSetting.findUnique);
const upsert = vi.mocked((prisma as any).appSetting.upsert);
const del = vi.mocked((prisma as any).appSetting.delete);

beforeEach(() => vi.clearAllMocks());

describe("otp-attempts (persistent)", () => {
  it("MAX_FAILED_ATTEMPTS = 3", () => expect(MAX_FAILED_ATTEMPTS).toBe(3));

  it("attemptsKeyFor ينظّف الفراغات والأرقام", () => {
    expect(attemptsKeyFor("  +31612345678 ")).toBe("otp-attempts:+31612345678");
    expect(attemptsKeyFor("a@b.test")).toBe("otp-attempts:a@b.test");
    expect(attemptsKeyFor(null)).toBe("otp-attempts:");
    expect(attemptsKeyFor(undefined)).toBe("otp-attempts:");
  });

  it("readFailedAttempts يرجّع عدداً صحيحاً موجباً", async () => {
    findUnique.mockResolvedValue({ value: "2" });
    expect(await readFailedAttempts("k")).toBe(2);
    findUnique.mockResolvedValue({ value: "abc" });
    expect(await readFailedAttempts("k")).toBe(0);
    findUnique.mockResolvedValue(null);
    expect(await readFailedAttempts("k")).toBe(0);
    findUnique.mockRejectedValue(new Error("db"));
    expect(await readFailedAttempts("k")).toBe(0);
  });

  it("writeFailedAttempts upsert قيمة نصية", async () => {
    await writeFailedAttempts("k", 3);
    expect(upsert).toHaveBeenCalledWith({ where: { key: "k" }, create: { key: "k", value: "3" }, update: { value: "3" } });
  });

  it("writeFailedAttempts لا يرمي عند فشل DB", async () => {
    upsert.mockRejectedValue(new Error("db"));
    await expect(writeFailedAttempts("k", 1)).resolves.toBeUndefined();
  });

  it("clearFailedAttempts يحذف ولا يرمي", async () => {
    del.mockResolvedValue({});
    await clearFailedAttempts("k");
    expect(del).toHaveBeenCalledWith({ where: { key: "k" } });
    del.mockRejectedValue(new Error("not found"));
    await expect(clearFailedAttempts("k")).resolves.toBeUndefined();
  });
});
