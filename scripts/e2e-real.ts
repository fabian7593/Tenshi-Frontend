/**
 * Builds the web and runs the end-to-end tests against the real backend (`playwright.real.config.ts`).
 * Usage: `npm run e2e:real` (extra arguments go to Playwright: `npm run e2e:real -- e2e/real/purchase.spec.ts`).
 *
 * The web is built in its own folder (`REAL_DIST_DIR`): the price list is kept in the cache of the build, and the cache of
 * the tests with the mock backend would hand this run the prices of the mock.
 */
import { spawnSync } from "node:child_process";
import { REAL_DIST_DIR } from "../e2e/real/config";

const env = { ...process.env, TENSHI_FRONTEND_DIST_DIR: REAL_DIST_DIR };

function run(args: string[]): number {
  const result = spawnSync(process.execPath, args, { stdio: "inherit", env });
  return result.status ?? 1;
}

const built = run(["node_modules/next/dist/bin/next", "build"]);
if (built !== 0) process.exit(built);
process.exit(
  run([
    "node_modules/@playwright/test/cli.js",
    "test",
    "-c",
    "playwright.real.config.ts",
    ...process.argv.slice(2),
  ]),
);
