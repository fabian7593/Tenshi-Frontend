import { z } from "zod";
import { checkOAuthProviders } from "./oauth";
import {
  checkPaymentTimeout,
  checkPaymentWait,
  checkPlansRevalidate,
  checkProxyHops,
  checkTimeout,
} from "./whole";

/**
 * Environment of Tenshi Frontend (specs/010-architecture.md, section 5).
 *
 * Pure module: it reads nothing from the process. `parseEnvironment` takes the environment as an
 * argument so the rules can be tested. Problems carry the NAME of the variable and a reason, never a value.
 */

export const LOG_LEVELS = ["error", "warn", "info", "debug"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const MIN_SECRET_LENGTH = 32;
export const SESSION_KEY_BYTES = 32;
const DEV_MARKER = /^dev[-_]?only/i;
const KEY_ID = /^[A-Za-z0-9_-]{1,16}$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Names of the variables, in the order of the documentation. */
export const ENV_NAMES = [
  "TENSHI_API_URL",
  "TENSHI_API_KEY",
  "TENSHI_FRONTEND_SESSION_KEYS",
  "TENSHI_FRONTEND_ORIGIN",
  "TENSHI_API_TIMEOUT_MS",
  "TENSHI_API_PAYMENT_TIMEOUT_MS",
  "TENSHI_FRONTEND_TRUSTED_PROXY_HOPS",
  "TENSHI_FRONTEND_OAUTH_PROVIDERS",
  "TENSHI_FRONTEND_LOG_LEVEL",
  "TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS",
  "TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS",
] as const;
export type EnvName = (typeof ENV_NAMES)[number];

/** Variables that must be set and strong in production. */
export const SECRET_NAMES: readonly EnvName[] = ["TENSHI_API_KEY", "TENSHI_FRONTEND_SESSION_KEYS"];

export interface SessionKey {
  id: string;
  key: Buffer;
}

export interface WebConfig {
  apiUrl: string;
  apiKey: string;
  sessionKeys: readonly SessionKey[];
  origin: string;
  /** True when the origin is https: cookies are Secure and use the __Host- prefix. */
  secureOrigin: boolean;
  apiTimeoutMs: number;
  /** The deadline of a call that pays: longer than the wait of the backend for the payment provider. */
  apiPaymentTimeoutMs: number;
  /** Reverse proxies in front of the web: the visitor IP is that many entries from the right of X-Forwarded-For. */
  trustedProxyHops: number;
  /**
   * Allow-list of social sign-in providers (optional). `null`: no list, the web shows every provider that
   * `GET /app/capabilities` offers. With a list, only the providers in both.
   */
  oauthProviders: readonly string[] | null;
  logLevel: LogLevel;
  /** How long the public price list is kept before it is read again (a change in the platform refreshes it at once). */
  plansRevalidateSeconds: number;
  /** How long the return page of a payment keeps asking for the result before it says "we keep confirming". */
  paymentWaitSeconds: number;
  production: boolean;
}

export interface ConfigProblem {
  name: string;
  problem: string;
}

export type ConfigResult =
  { ok: true; config: WebConfig } | { ok: false; problems: ConfigProblem[] };

export interface ParseOptions {
  /** Production rules (default: NODE_ENV of the environment is "production"). */
  production?: boolean;
}

type Env = Readonly<Record<string, string | undefined>>;

const emptyToUndefined = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

/** Parses "v2:<base64>,v1:<base64>" into keys; null entries mark malformed items. */
export function parseSessionKeys(raw: string): { keys: SessionKey[]; problems: string[] } {
  const keys: SessionKey[] = [];
  const problems: string[] = [];
  for (const item of raw.split(",")) {
    const separator = item.indexOf(":");
    const id = separator < 0 ? "" : item.slice(0, separator).trim();
    const encoded = separator < 0 ? "" : item.slice(separator + 1).trim();
    if (!KEY_ID.test(id)) {
      problems.push(
        "every key needs an id (letters, digits, - or _, up to 16 characters) before ':'",
      );
      continue;
    }
    if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(encoded)) {
      problems.push(`key "${id}" is not base64`);
      continue;
    }
    const key = Buffer.from(encoded, "base64");
    if (key.length !== SESSION_KEY_BYTES) {
      problems.push(`key "${id}" must decode to ${SESSION_KEY_BYTES} bytes`);
      continue;
    }
    keys.push({ id, key });
  }
  return { keys, problems };
}

/** A key whose bytes barely vary (all zeros, a repeated text) is not random. */
function isLowEntropy(key: Buffer): boolean {
  return new Set(key).size < 8;
}

function isLocalOrigin(origin: URL): boolean {
  return LOCAL_HOSTS.has(origin.hostname);
}

function checkApiUrl(raw: string | undefined, problems: ConfigProblem[]): string | null {
  const value = emptyToUndefined(raw);
  if (value === undefined) {
    problems.push({ name: "TENSHI_API_URL", problem: "is missing" });
    return null;
  }
  const parsed = z.url({ protocol: /^https?$/ }).safeParse(value);
  if (!parsed.success) {
    problems.push({ name: "TENSHI_API_URL", problem: "is not an http or https address" });
    return null;
  }
  return value.replace(/\/+$/, "");
}

function checkOrigin(
  raw: string | undefined,
  production: boolean,
  problems: ConfigProblem[],
): { origin: string; secure: boolean } | null {
  const value = emptyToUndefined(raw);
  if (value === undefined) {
    problems.push({ name: "TENSHI_FRONTEND_ORIGIN", problem: "is missing" });
    return null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    problems.push({ name: "TENSHI_FRONTEND_ORIGIN", problem: "is not a valid address" });
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    problems.push({ name: "TENSHI_FRONTEND_ORIGIN", problem: "must be an http or https origin" });
    return null;
  }
  if (url.origin !== value.replace(/\/+$/, "")) {
    problems.push({
      name: "TENSHI_FRONTEND_ORIGIN",
      problem: "must be only an origin (scheme, host and port), without a path",
    });
    return null;
  }
  if (production && url.protocol !== "https:" && !isLocalOrigin(url)) {
    problems.push({
      name: "TENSHI_FRONTEND_ORIGIN",
      problem: "must be https in production (http is allowed only on localhost)",
    });
    return null;
  }
  return { origin: url.origin, secure: url.protocol === "https:" };
}

function checkApiKey(
  raw: string | undefined,
  production: boolean,
  problems: ConfigProblem[],
): string | null {
  const value = emptyToUndefined(raw);
  if (value === undefined) {
    problems.push({ name: "TENSHI_API_KEY", problem: "is missing" });
    return null;
  }
  if (production) {
    if (DEV_MARKER.test(value)) {
      problems.push({ name: "TENSHI_API_KEY", problem: "is a development-only value" });
    } else if (value.length < MIN_SECRET_LENGTH) {
      problems.push({
        name: "TENSHI_API_KEY",
        problem: `is shorter than ${MIN_SECRET_LENGTH} characters`,
      });
    } else if (new Set(value).size < 8) {
      problems.push({
        name: "TENSHI_API_KEY",
        problem: "is not random (too few different characters)",
      });
    }
  }
  return value;
}

function checkSessionKeys(
  raw: string | undefined,
  production: boolean,
  problems: ConfigProblem[],
): SessionKey[] | null {
  const value = emptyToUndefined(raw);
  const name = "TENSHI_FRONTEND_SESSION_KEYS";
  if (value === undefined) {
    problems.push({ name, problem: "is missing" });
    return null;
  }
  const { keys, problems: formatProblems } = parseSessionKeys(value);
  formatProblems.forEach((problem) => problems.push({ name, problem }));
  if (formatProblems.length > 0 || keys.length === 0) return null;

  const ids = keys.map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) problems.push({ name, problem: "has a repeated key id" });
  const material = keys.map((entry) => entry.key.toString("base64"));
  if (new Set(material).size !== material.length)
    problems.push({ name, problem: "has the same key twice" });

  if (production) {
    if (
      DEV_MARKER.test(value) ||
      keys.some((entry) => entry.key.toString("utf8").toLowerCase().startsWith("dev-only"))
    ) {
      problems.push({ name, problem: "has a development-only key" });
    }
    if (keys.some((entry) => isLowEntropy(entry.key))) {
      problems.push({ name, problem: "has a key that is not random (too few different bytes)" });
    }
  }
  return keys;
}

function checkLogLevel(raw: string | undefined, problems: ConfigProblem[]): LogLevel {
  const value = emptyToUndefined(raw);
  if (value === undefined) return "info";
  const parsed = z.enum(LOG_LEVELS).safeParse(value);
  if (!parsed.success) {
    problems.push({
      name: "TENSHI_FRONTEND_LOG_LEVEL",
      problem: `must be one of ${LOG_LEVELS.join(", ")}`,
    });
    return "info";
  }
  return parsed.data;
}

/** Secrets must not be reused for another purpose. */
function checkRepeated(env: Env, problems: ConfigProblem[]): void {
  const api = emptyToUndefined(env.TENSHI_API_KEY);
  const keys = emptyToUndefined(env.TENSHI_FRONTEND_SESSION_KEYS);
  if (api === undefined || keys === undefined) return;
  const apiAsBase64 = Buffer.from(api).toString("base64");
  if (
    keys
      .split(",")
      .some(
        (item) =>
          item.slice(item.indexOf(":") + 1).trim() === apiAsBase64 ||
          item.slice(item.indexOf(":") + 1).trim() === api,
      )
  ) {
    problems.push({
      name: "TENSHI_FRONTEND_SESSION_KEYS",
      problem: "reuses the value of TENSHI_API_KEY",
    });
  }
}

/** Validates the environment. In production a missing, short, development or repeated value is a problem. */
export function parseEnvironment(env: Env, options: ParseOptions = {}): ConfigResult {
  const production = options.production ?? env.NODE_ENV === "production";
  const problems: ConfigProblem[] = [];

  const apiUrl = checkApiUrl(env.TENSHI_API_URL, problems);
  const apiKey = checkApiKey(env.TENSHI_API_KEY, production, problems);
  const sessionKeys = checkSessionKeys(env.TENSHI_FRONTEND_SESSION_KEYS, production, problems);
  const origin = checkOrigin(env.TENSHI_FRONTEND_ORIGIN, production, problems);
  const apiTimeoutMs = checkTimeout(env.TENSHI_API_TIMEOUT_MS, problems);
  const apiPaymentTimeoutMs = checkPaymentTimeout(env.TENSHI_API_PAYMENT_TIMEOUT_MS, problems);
  const trustedProxyHops = checkProxyHops(env.TENSHI_FRONTEND_TRUSTED_PROXY_HOPS, problems);
  const oauthProviders = checkOAuthProviders(env.TENSHI_FRONTEND_OAUTH_PROVIDERS, problems);
  const logLevel = checkLogLevel(env.TENSHI_FRONTEND_LOG_LEVEL, problems);
  const plansRevalidateSeconds = checkPlansRevalidate(
    env.TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS,
    problems,
  );
  const paymentWaitSeconds = checkPaymentWait(env.TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS, problems);
  if (production) checkRepeated(env, problems);

  if (
    problems.length > 0 ||
    apiUrl === null ||
    apiKey === null ||
    sessionKeys === null ||
    origin === null
  ) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    config: {
      apiUrl,
      apiKey,
      sessionKeys,
      origin: origin.origin,
      secureOrigin: origin.secure,
      apiTimeoutMs,
      apiPaymentTimeoutMs,
      trustedProxyHops,
      oauthProviders,
      logLevel,
      plansRevalidateSeconds,
      paymentWaitSeconds,
      production,
    },
  };
}

/** One line per problem: names and reasons only. */
export function describeProblems(problems: readonly ConfigProblem[]): string {
  return problems.map((entry) => ` - ${entry.name} ${entry.problem}`).join("\n");
}

/** Throws with the names of the problems (never values) when the environment is not valid. */
export function assertValidEnvironment(env: Env, options: ParseOptions = {}): WebConfig {
  const result = parseEnvironment(env, options);
  if (!result.ok) {
    throw new Error(
      `Invalid configuration of Tenshi Frontend:\n${describeProblems(result.problems)}`,
    );
  }
  return result.config;
}
