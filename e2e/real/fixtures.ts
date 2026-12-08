import { test as base, type TestInfo } from "@playwright/test";
import { Backend } from "./api";
import { loadRealSetup, type RealSettings } from "./config";
import { BrowserGuard } from "./guard";
import { waitForLink, snapshotOf } from "./outbox";

/** The password of the accounts that the tests create: a test value that passes the policy of the backend. */
export const TEST_PASSWORD = "Kz7!orbit-lantern-2026";

export interface Real {
  settings: RealSettings;
  api: Backend;
  /** A new address for this run: `e2e-<run>-<n>@example.com`. Never the same twice, not even after a worker restart. */
  email: () => string;
  /** The path of the link in the next email to `address` that looks like `shape` (waits for the email to arrive). */
  linkFor: (address: string, shape: RegExp, before?: ReadonlySet<string>) => Promise<string>;
  /** The emails to `address` that exist now, to tell a new one from them. */
  emailsBefore: (address: string) => ReadonlySet<string>;
}

const setup = loadRealSetup();
let counter = 0;

function skipWithoutSetup(testInfo: TestInfo): RealSettings {
  if (!setup.ready) {
    testInfo.skip(true, setup.message);
    throw new Error(setup.message);
  }
  return setup;
}

export const test = base.extend<{ real: Real; guard: BrowserGuard }>({
  // Every test is watched: a 5xx of the web, bad JSON, or a secret in what the browser received fails it
  guard: [
    async ({ context, real }, provide) => {
      const guard = new BrowserGuard(real.settings.webOrigin, {
        apiKey: real.settings.apiKey,
        apiUrl: real.settings.apiUrl,
      });
      guard.watch(context);
      await provide(guard);
      await guard.assertClean();
    },
    { auto: true },
  ],
  real: async ({}, provide, testInfo) => {
    const settings = skipWithoutSetup(testInfo);
    counter += 1;
    await provide({
      settings,
      api: new Backend(settings),
      email: () => {
        counter += 1;
        return `e2e-${settings.runId}-${testInfo.workerIndex}${counter}@example.com`;
      },
      linkFor: (address, shape, before) =>
        waitForLink(
          settings.outboxDir,
          address,
          shape,
          before === undefined ? {} : { ignore: before },
        ),
      emailsBefore: (address) => snapshotOf(settings.outboxDir, address),
    });
  },
});

export { expect } from "@playwright/test";
