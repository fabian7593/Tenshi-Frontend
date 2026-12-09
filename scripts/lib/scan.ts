import { randomBytes } from "node:crypto";
import { ENV_NAMES, type EnvName } from "../../src/lib/config/schema";

/** Server-only variables: neither their names nor their values may reach the browser. */
export const SERVER_NAMES: readonly EnvName[] = ENV_NAMES;
/** Values that are secret or private. The origin is public by nature and is not a canary. */
const CANARY_NAMES: readonly EnvName[] = [
  "TENSHI_API_URL",
  "TENSHI_API_KEY",
  "TENSHI_FRONTEND_SESSION_KEYS",
  "TENSHI_FRONTEND_TRUSTED_PROXY_KEY",
];

export type Canaries = Record<string, string>;

/** Environment for the canary build: valid production values that exist only for this run. */
export function makeCanaries(
  port: number,
  random: (bytes: number) => Buffer = randomBytes,
): Canaries {
  const hex = (bytes: number) => random(bytes).toString("hex");
  return {
    NODE_ENV: "production",
    TENSHI_API_URL: `http://canary-${hex(6)}.internal:8999`,
    TENSHI_API_KEY: `ck${hex(30)}`,
    TENSHI_FRONTEND_SESSION_KEYS: `c1:${random(32).toString("base64")},c0:${random(32).toString("base64")}`,
    TENSHI_FRONTEND_TRUSTED_PROXY_KEY: `pk${hex(30)}`,
    TENSHI_FRONTEND_ORIGIN: `http://localhost:${port}`,
    TENSHI_API_TIMEOUT_MS: "5000",
    TENSHI_FRONTEND_LOG_LEVEL: "warn",
  };
}

/** Every text that must not appear: the values (and each key of the list, in base64 and in hex). */
export function secretValues(canaries: Canaries): { name: EnvName; value: string }[] {
  const result: { name: EnvName; value: string }[] = [];
  for (const name of CANARY_NAMES) {
    const value = canaries[name];
    if (value === undefined) continue;
    if (name === "TENSHI_FRONTEND_SESSION_KEYS") {
      for (const item of value.split(",")) {
        const encoded = item.slice(item.indexOf(":") + 1);
        result.push({ name, value: encoded });
        result.push({ name, value: Buffer.from(encoded, "base64").toString("hex") });
      }
    } else {
      result.push({ name, value });
    }
  }
  return result;
}

export interface Leak {
  file: string;
  /** Name of the variable (never the value). */
  name: string;
  kind: "name" | "value";
}

export function findLeaks(file: string, content: string, canaries: Canaries): Leak[] {
  const leaks: Leak[] = [];
  for (const name of SERVER_NAMES) {
    if (content.includes(name)) leaks.push({ file, name, kind: "name" });
  }
  for (const { name, value } of secretValues(canaries)) {
    if (value !== "" && content.includes(value)) leaks.push({ file, name, kind: "value" });
  }
  return leaks;
}

/** Files that are source maps, or scripts and styles that point to one. */
export function sourceMapProblems(file: string, content: string | null): string[] {
  const problems: string[] = [];
  if (file.endsWith(".map")) problems.push(`${file}: source map published`);
  else if (content !== null && /[#@]\s*sourceMappingURL=/.test(content))
    problems.push(`${file}: points to a source map`);
  return problems;
}

/** `/_next/static/...` addresses of the scripts and styles of a page. */
export function staticAssets(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?#]+)/g)) {
    if (match[1] !== undefined) found.add(match[1]);
  }
  return [...found].sort();
}

/** Headers that every answer of the web must carry. */
export const REQUIRED_HEADERS = [
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
  "cross-origin-resource-policy",
] as const;

export function headerProblems(headers: Pick<Headers, "get" | "has">): string[] {
  const problems = REQUIRED_HEADERS.filter((name) => !headers.has(name)).map(
    (name) => `missing header ${name}`,
  );
  if (headers.has("x-powered-by")) problems.push("x-powered-by is present");
  const csp = headers.get("content-security-policy") ?? "";
  if (!/'nonce-[A-Za-z0-9+/=]+'/.test(csp)) problems.push("the CSP has no nonce");
  return problems;
}
