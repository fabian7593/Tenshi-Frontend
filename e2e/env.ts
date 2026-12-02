import { createHash } from "node:crypto";

/**
 * Settings of the end-to-end run. The keys are test fixtures derived from fixed phrases at run time (they protect
 * nothing and never leave this machine): they only have to pass the same strength rules as production keys.
 */
const digest = (phrase: string) => createHash("sha256").update(phrase);

export const E2E = {
  mockPort: 4010,
  webPort: 3101,
  apiKey: digest("tenshi-web e2e api key").digest("hex"),
  sessionKeys: `e1:${digest("tenshi-web e2e session key").digest("base64")}`,
  get webOrigin() {
    return `http://localhost:${this.webPort}`;
  },
  get mockUrl() {
    return `http://127.0.0.1:${this.mockPort}`;
  },
} as const;
