import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.join(root, "src"),
      // server-only throws outside a server bundle; tests run on the server side of the code
      "server-only": path.join(root, "test/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text", "json-summary", "lcov"],
      include: [
        "src/lib/**/*.ts",
        "src/proxy.ts",
        "src/instrumentation.ts",
        "src/instrumentation-node.ts",
        "src/features/*/dal/**/*.ts",
        "src/features/*/actions/**/*.ts",
        "scripts/cli/**/*.ts",
        "scripts/lib/**/*.ts",
      ],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts", "**/index.ts", "**/helpers.ts"],
      thresholds: {
        "src/lib/**": { lines: 90, functions: 90, branches: 90, statements: 90 },
        "src/proxy.ts": { lines: 90, functions: 90, branches: 85, statements: 90 },
        "scripts/cli/**": { lines: 90, functions: 90, branches: 85, statements: 90 },
      },
    },
  },
});
