import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Settings of the end-to-end run against the real backend (`playwright.real.config.ts`).
 *
 * Nothing about this machine lives in the repository. Two variables say where things are:
 * - `TENSHI_BACKEND_DIR`: the folder of the Tenshi backend (a checkout of the version in `contract/VERSION`);
 * - `TENSHI_E2E_REAL_ENV`: a local `KEY=value` file with everything the backend needs (database, secrets, super admin,
 *   email outbox) and the session key of the web. It holds secrets: the code reads it and hands the values to the
 *   processes, and never prints, copies or stores them anywhere else.
 * Without them the suite skips itself with a message that says what is missing (so `npm run e2e` and the CI of every day
 * stay the same).
 */

/** Ports that belong to other projects of the same machine: this suite never opens or touches them. */
export const FORBIDDEN_PORTS = [3000, 3001, 3300, 3301, 3302, 3311] as const;

/** The folder the web is built into for this suite (`.next-<name>` is the form the configuration accepts). */
export const REAL_DIST_DIR = ".next-e2e-real";

const DEFAULT_WEB_ORIGIN = "http://localhost:3102";
const DEFAULT_PAYMENT_WAIT_SECONDS = "15";

export interface RealSettings {
  ready: true;
  backendDir: string;
  envFile: string;
  /** Everything the backend process gets (the file, with the return addresses of the payments set by the code). */
  backendEnv: Record<string, string>;
  /** The environment of the web process (`next start`). */
  webEnv: Record<string, string>;
  apiUrl: string;
  apiKey: string;
  backendPort: number;
  webOrigin: string;
  webPort: number;
  /** A second copy of the web (the next port) on the same backend: the test of several copies uses it. */
  secondWebOrigin: string;
  secondWebPort: number;
  /** The environment of the second copy: the same as the first one, with its own origin. */
  secondWebEnv: Record<string, string>;
  outboxDir: string;
  /**
   * The key the web shares with the backend for the visitor IP (`TENSHI_TRUSTED_PROXY_KEY` of the file), or null when the
   * file has none. The tests that read the IP the backend recorded run only with it.
   */
  trustedProxyKey: string | null;
  superAdmin: { email: string; password: string };
  /** One value for the whole run: the accounts of this run carry it in their address. */
  runId: string;
}

export interface RealMissing {
  ready: false;
  missing: string[];
  message: string;
}

export type RealSetup = RealSettings | RealMissing;

/** Reads a `KEY=value` file: comments and blank lines are skipped, one pair of quotes around a value is removed. */
export function parseEnvFile(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const equals = line.indexOf("=");
    if (equals < 1) continue;
    const key = line.slice(0, equals).trim();
    let value = line.slice(equals + 1).trim();
    const quote = value.charAt(0);
    if ((quote === '"' || quote === "'") && value.length > 1 && value.endsWith(quote)) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const REQUIRED_KEYS = [
  "TENSHI_PORT",
  "TENSHI_SECRET_API_KEY",
  "TENSHI_FRONTEND_SESSION_KEYS",
  "TENSHI_SUPER_ADMIN_EMAIL",
  "TENSHI_SUPER_ADMIN_PASSWORD",
  "TENSHI__EMAIL__OUTBOX_DIR",
] as const;

function portOf(value: string | undefined): number | null {
  if (value === undefined || !/^\d{2,5}$/.test(value)) return null;
  const port = Number(value);
  return port > 0 && port < 65_536 ? port : null;
}

function describeMissing(missing: string[]): string {
  return [
    "The end-to-end tests against the real backend were skipped.",
    ...missing.map((item) => `  - ${item}`),
    "See docs/en/testing.md ('End-to-end tests against the real backend').",
  ].join("\n");
}

/** The settings of the run, or what is missing. `source` is the process environment (a parameter for the tests). */
export function loadRealSetup(source: Record<string, string | undefined> = process.env): RealSetup {
  const missing: string[] = [];
  const backendDir = source.TENSHI_BACKEND_DIR?.trim() ?? "";
  const envFile = source.TENSHI_E2E_REAL_ENV?.trim() ?? "";
  if (backendDir === "")
    missing.push("TENSHI_BACKEND_DIR is not set (the folder of the Tenshi backend).");
  else if (!existsSync(path.join(backendDir, "package.json")))
    missing.push("TENSHI_BACKEND_DIR does not point to a folder with a package.json.");
  if (envFile === "")
    missing.push("TENSHI_E2E_REAL_ENV is not set (a KEY=value file with the backend settings).");
  else if (!existsSync(envFile) || !statSync(envFile).isFile())
    missing.push("TENSHI_E2E_REAL_ENV does not point to a file.");
  if (missing.length > 0) return { ready: false, missing, message: describeMissing(missing) };

  const fromFile = parseEnvFile(readFileSync(envFile, "utf8"));
  for (const key of REQUIRED_KEYS) {
    if ((fromFile[key] ?? "") === "") missing.push(`${key} is missing in the settings file.`);
  }
  const backendPort = portOf(fromFile.TENSHI_PORT);
  if (backendPort === null && !missing.some((item) => item.startsWith("TENSHI_PORT")))
    missing.push("TENSHI_PORT in the settings file is not a port number.");
  if (missing.length > 0 || backendPort === null)
    return { ready: false, missing, message: describeMissing(missing) };

  const webOrigin = new URL(fromFile.TENSHI__COMPANY__FRONT_END_HOST ?? DEFAULT_WEB_ORIGIN).origin;
  const webPort = portOf(new URL(webOrigin).port) ?? 80;
  const secondWebPort = webPort + 1;
  const used = [backendPort, webPort, secondWebPort].filter((port) =>
    (FORBIDDEN_PORTS as readonly number[]).includes(port),
  );
  if (used.length > 0) {
    missing.push(`The port ${used.join(", ")} belongs to another project: choose other ports.`);
    return { ready: false, missing, message: describeMissing(missing) };
  }

  // The same value in every process of the run (the workers read the configuration again)
  source.E2E_REAL_RUN ??= Date.now().toString(36);
  const apiUrl = `http://localhost:${backendPort}`;
  const apiKey = fromFile.TENSHI_SECRET_API_KEY ?? "";
  // These win over what the file says:
  // - the backend sends the browser back to the web of the run after a payment;
  // - the limit of requests per IP is raised: the web calls the backend from one address (and so do the tests), and every
  //   page of the web makes several calls, so the limit of a real deployment would stop a run of tests;
  // - the job of the renewals runs every minute (every hour in a real deployment), so a test can wait for it;
  // - the records of the domains under `example.com` come from a file that a test writes (`dns-preload.cjs`).
  const outboxDir = path.resolve(backendDir, fromFile.TENSHI__EMAIL__OUTBOX_DIR ?? "");
  const preload = fileURLToPath(new URL("./dns-preload.cjs", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const backendEnv: Record<string, string> = {
    ...fromFile,
    TENSHI__PAYMENTS__RETURN_URL: `${webOrigin}/billing/return`,
    TENSHI__PAYMENTS__CANCEL_URL: `${webOrigin}/billing/plans?canceled=1`,
    TENSHI__SERVER__RATE_LIMIT__MAX_REQUESTS: "100000",
    TENSHI__PLANS__MAINTENANCE_INTERVAL_MINUTES: "1",
    E2E_DNS_RECORDS: path.join(outboxDir, "dns-records.json"),
    NODE_OPTIONS: `--require "${preload}"`,
  };
  const trustedProxyKey =
    (fromFile.TENSHI_TRUSTED_PROXY_KEY ?? "") === ""
      ? null
      : (fromFile.TENSHI_TRUSTED_PROXY_KEY ?? "");
  const webEnv: Record<string, string> = {
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    TENSHI_FRONTEND_DIST_DIR: REAL_DIST_DIR,
    TENSHI_API_URL: apiUrl,
    TENSHI_API_KEY: apiKey,
    TENSHI_FRONTEND_SESSION_KEYS: fromFile.TENSHI_FRONTEND_SESSION_KEYS ?? "",
    TENSHI_FRONTEND_ORIGIN: webOrigin,
    TENSHI_API_TIMEOUT_MS: "15000",
    TENSHI_FRONTEND_TRUSTED_PROXY_HOPS: "1",
    ...(trustedProxyKey === null ? {} : { TENSHI_FRONTEND_TRUSTED_PROXY_KEY: trustedProxyKey }),
    TENSHI_FRONTEND_LOG_LEVEL: "error",
    // The price list is read again after one second, so a plan the super admin just made shows up on /pricing
    TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS: "1",
    TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS: DEFAULT_PAYMENT_WAIT_SECONDS,
  };
  return {
    ready: true,
    backendDir: path.resolve(backendDir),
    envFile: path.resolve(envFile),
    backendEnv,
    webEnv,
    apiUrl,
    apiKey,
    backendPort,
    webOrigin,
    webPort,
    secondWebOrigin: `http://localhost:${secondWebPort}`,
    secondWebPort,
    secondWebEnv: { ...webEnv, TENSHI_FRONTEND_ORIGIN: `http://localhost:${secondWebPort}` },
    outboxDir,
    trustedProxyKey,
    superAdmin: {
      email: fromFile.TENSHI_SUPER_ADMIN_EMAIL ?? "",
      password: fromFile.TENSHI_SUPER_ADMIN_PASSWORD ?? "",
    },
    runId: source.E2E_REAL_RUN,
  };
}
