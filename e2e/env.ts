import { createHash } from "node:crypto";

/**
 * Settings of the end-to-end run. The keys are test fixtures derived from fixed phrases at run time (they protect
 * nothing and never leave this machine): they only have to pass the same strength rules as production keys.
 */
const digest = (phrase: string) => createHash("sha256").update(phrase);

/**
 * Which copy of the suite this is (0 when there is only one). Copies run at the same time, each one with its own web, its
 * own mock backend and a part of the tests: `E2E_COPY=1 npx playwright test --shard=2/4`. `E2E_WEB_DIR` is the folder of
 * its build (playwright.config.ts).
 */
const copy = Number(process.env.E2E_COPY ?? "0");

export const E2E = {
  copy,
  mockPort: 4010 + copy,
  webPort: 3101 + copy,
  apiKey: digest("tenshi-web e2e api key").digest("hex"),
  sessionKeys: `e1:${digest("tenshi-web e2e session key").digest("base64")}`,
  get webOrigin() {
    return `http://localhost:${this.webPort}`;
  },
  get mockUrl() {
    return `http://127.0.0.1:${this.mockPort}`;
  },
} as const;
