import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./e2e/env";

/**
 * End-to-end tests against a mock backend (e2e/mock-backend). Build first (`npm run build`); `npm run e2e` does it.
 * Set PLAYWRIGHT_BROWSERS_PATH to where the browsers live; the browsers are never downloaded by this project.
 * One worker: the tests share one mock backend and reset it before each test.
 *
 * Browsers: the CI runs Chromium, Firefox and WebKit on every pull request. On a developer machine only Chromium runs,
 * which is about three times faster; `npm run e2e:all` (or E2E_ALL_BROWSERS=1) runs the three locally too.
 */
const ALL_PROJECTS = [
  { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  { name: "webkit", use: { ...devices["Desktop Safari"] } },
];
const allBrowsers = Boolean(process.env.CI) || process.env.E2E_ALL_BROWSERS === "1";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  // The tests against the real backend have their own configuration (playwright.real.config.ts)
  testIgnore: "**/real/**",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  timeout: 60_000,
  // One folder per copy, never one inside another: a run empties its own when it starts
  outputDir: `test-results/copy-${E2E.copy}`,
  use: { baseURL: E2E.webOrigin, trace: "retain-on-failure" },
  projects: allBrowsers
    ? ALL_PROJECTS
    : ALL_PROJECTS.filter((project) => project.name === "chromium"),
  webServer: [
    {
      command: "node node_modules/tsx/dist/cli.mjs e2e/mock-backend/main.ts",
      url: `${E2E.mockUrl}/__calls`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `node node_modules/next/dist/bin/next start -p ${E2E.webPort}`,
      // A copy needs a build of its own: the price list is kept on disk, inside `.next`
      ...(process.env.E2E_WEB_DIR === undefined ? {} : { cwd: process.env.E2E_WEB_DIR }),
      url: `${E2E.webOrigin}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        TENSHI_FRONTEND_COMPONENTS_PAGE: "1",
        TENSHI_API_URL: E2E.mockUrl,
        TENSHI_API_KEY: E2E.apiKey,
        TENSHI_FRONTEND_SESSION_KEYS: E2E.sessionKeys,
        TENSHI_FRONTEND_ORIGIN: E2E.webOrigin,
        TENSHI_API_TIMEOUT_MS: "3000",
        TENSHI_FRONTEND_TRUSTED_PROXY_HOPS: "1",
        TENSHI_FRONTEND_LOG_LEVEL: "error",
        // The price list is read again after one second, so a test starts from what the mock says now
        TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS: "1",
        // The return page asks for a short time, so the "we keep confirming" message can be seen in a test
        TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS: "8",
      },
    },
  ],
});
