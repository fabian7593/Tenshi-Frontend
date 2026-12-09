import type { ConfigProblem } from "./schema";

/** The shortest secret production accepts (the same floor as the API key). */
const MIN_LENGTH = 32;
const DEV_MARKER = /^dev[-_]?only/i;
const NAME = "TENSHI_FRONTEND_TRUSTED_PROXY_KEY";

/**
 * `TENSHI_FRONTEND_TRUSTED_PROXY_KEY`: optional (without it the visitor IP goes as `X-Forwarded-For`). In production it
 * must be as strong as the backend asks for its own copy (`TENSHI_TRUSTED_PROXY_KEY`, 32 characters or more).
 */
export function checkProxyKey(
  raw: string | undefined,
  production: boolean,
  problems: ConfigProblem[],
): string | null {
  const value = raw === undefined || raw.trim() === "" ? undefined : raw.trim();
  if (value === undefined) return null;
  if (production) {
    if (DEV_MARKER.test(value))
      problems.push({ name: NAME, problem: "is a development-only value" });
    else if (value.length < MIN_LENGTH)
      problems.push({ name: NAME, problem: `is shorter than ${String(MIN_LENGTH)} characters` });
    else if (new Set(value).size < 8)
      problems.push({ name: NAME, problem: "is not random (too few different characters)" });
  }
  return value;
}

const present = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

/** Secrets must not be reused for another purpose: the session keys and the proxy key are not the API key. */
export function checkRepeated(
  env: Readonly<Record<string, string | undefined>>,
  problems: ConfigProblem[],
): void {
  const api = present(env.TENSHI_API_KEY);
  if (api === undefined) return;
  const keys = present(env.TENSHI_FRONTEND_SESSION_KEYS);
  const apiAsBase64 = Buffer.from(api).toString("base64");
  if (
    keys
      ?.split(",")
      .some((item) => [apiAsBase64, api].includes(item.slice(item.indexOf(":") + 1).trim()))
  ) {
    problems.push({
      name: "TENSHI_FRONTEND_SESSION_KEYS",
      problem: "reuses the value of TENSHI_API_KEY",
    });
  }
  if (present(env.TENSHI_FRONTEND_TRUSTED_PROXY_KEY) === api) {
    problems.push({ name: NAME, problem: "reuses the value of TENSHI_API_KEY" });
  }
}
