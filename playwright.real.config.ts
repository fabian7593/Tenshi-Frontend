import net from "node:net";
import { defineConfig, devices } from "@playwright/test";
import { loadRealSetup } from "./e2e/real/config";

/**
 * End-to-end tests against the REAL Tenshi backend (`e2e/real`), with a real database and the email outbox.
 * `npm run e2e:real` builds the web and runs this file. The mock-backend tests (`playwright.config.ts`) stay as they are:
 * they check the contract fast and in three browsers; this one checks the main paths against the real thing, in Chromium.
 *
 * It needs `TENSHI_BACKEND_DIR` and `TENSHI_E2E_REAL_ENV` (see `e2e/real/config.ts` and docs/en/testing.md). Without them
 * the tests skip themselves and say what is missing.
 *
 * It starts the backend (`npm run setup -- --yes` is idempotent: database, tables and super admin if they are missing;
 * then `npm run dev`) and two copies of the web (`next start`, on the ports 3102 and 3103). It never kills a process and never touches a port that is taken: if one
 * is, it names it and stops. Nothing is ever deleted from the database: every run creates its own accounts.
 */
const setup = loadRealSetup();

/** Stops with the number of the port when something already listens there (that process is not ours to stop). */
async function assertFree(port: number): Promise<void> {
  const taken = await new Promise<boolean>((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      resolve(false);
    });
  });
  if (taken)
    throw new Error(
      `The port ${port} is already in use. Free it yourself: this suite never stops a process.`,
    );
}

// The worker reads this file again while the servers already run: only the main process checks the ports
const inWorker = process.env.TEST_WORKER_INDEX !== undefined;
if (setup.ready) {
  if (!inWorker) {
    await assertFree(setup.backendPort);
    await assertFree(setup.webPort);
    await assertFree(setup.secondWebPort);
  }
} else if (!inWorker) {
  console.log(setup.message);
}

export default defineConfig({
  testDir: "./e2e/real",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? "github" : "list",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // No trace: a trace keeps what was typed, and the super admin signs in with a real password from the settings file
  use: { baseURL: setup.ready ? setup.webOrigin : undefined, trace: "off", screenshot: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: setup.ready
    ? [
        {
          command: "npm run setup -- --yes && npm run dev",
          cwd: setup.backendDir,
          url: `${setup.apiUrl}/ready`,
          reuseExistingServer: false,
          timeout: 240_000,
          env: setup.backendEnv,
        },
        {
          command: `node node_modules/next/dist/bin/next start -p ${setup.webPort}`,
          url: `${setup.webOrigin}/api/health`,
          reuseExistingServer: false,
          timeout: 60_000,
          env: setup.webEnv,
        },
        // A second copy of the web on the same backend (the test of several copies of the web)
        {
          command: `node node_modules/next/dist/bin/next start -p ${setup.secondWebPort}`,
          url: `${setup.secondWebOrigin}/api/health`,
          reuseExistingServer: false,
          timeout: 60_000,
          env: setup.secondWebEnv,
        },
      ]
    : [],
});
