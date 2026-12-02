/**
 * Runs the end-to-end tests in Chromium, Firefox and WebKit on a developer machine (the CI always runs the three).
 * Usage: `npm run e2e:all` (it builds first). Extra arguments go to Playwright: `npm run e2e:all -- e2e/a11y.spec.ts`.
 */
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, E2E_ALL_BROWSERS: "1" },
});
process.exit(result.status ?? 1);
