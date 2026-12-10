import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // مفاتيح اختبار فقط (ليست أسراراً): crypto.ts يرفض العمل دون ENCRYPTION_SECRET.
    env: {
      ENCRYPTION_SECRET: "vitest-only-encryption-secret-not-a-real-key",
    },
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      exclude: [
        "node_modules/",
        "src/e2e/",
        "**/*.config.*",
        "**/*.d.ts",
      ],
      include: ["src/lib/**"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
