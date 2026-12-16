import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

describe("production build and dashboard safety", () => {
  it("keeps database mutations out of the build script", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.scripts.build).toContain("prisma");
    expect(pkg.scripts.build).toContain("generate");
    expect(pkg.scripts.build).toContain("next build");
    expect(pkg.scripts.build).not.toContain("db push");
    expect(pkg.scripts.build).not.toContain("31-migrate");
    expect(pkg.scripts.build).not.toContain("seed.cjs");
  });

  it("provides an explicit database deployment command", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.scripts["db:deploy"]).toContain("31-migrate");
    expect(pkg.scripts["db:deploy"]).toContain("33-migrate-vault-encryption");
    expect(pkg.scripts["db:deploy"]).toContain("seed.cjs");
    expect(pkg.scripts["check:prod"]).toContain("verify-production-env");
  });

  it("contains no legacy dashboard pages outside v2", () => {
    const dashboard = join(root, "src/app/[locale]/dashboard");
    const walk = (dir: string): string[] => {
      if (!existsSync(dir)) return [];
      return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return walk(full);
        return entry.name === "page.tsx" ? [full] : [];
      });
    };
    const pages = walk(dashboard);
    expect(pages.length).toBeGreaterThan(20);
    expect(pages.every((file) => file.includes(`${join("dashboard", "v2")}`))).toBe(true);
  });

  it("keeps redirects for every removed legacy dashboard entry", () => {
    const config = readFileSync(join(root, "next.config.mjs"), "utf8");
    for (const route of [
      "feature-flags",
      "membership-cards",
      "members/vault",
      "donations",
      "revenue",
      "roles",
      "member-profile",
      "pages",
    ]) {
      expect(config).toMatch(new RegExp(`["']?${route}["']?\\s*:`));
    }
  });
});
