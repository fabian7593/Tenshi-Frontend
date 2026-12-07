import { z } from "zod";
import type { ConfigProblem, EnvName } from "./schema";

/** The settings that are whole numbers inside a range (deadline, proxies, how long the price list is kept). */

const emptyToUndefined = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

/** A whole number between `min` and `max`; the fallback when it is not set, and a problem (by name) when it is wrong. */
function checkWhole(
  name: EnvName,
  raw: string | undefined,
  range: { fallback: number; min: number; max: number },
  problems: ConfigProblem[],
): number {
  const value = emptyToUndefined(raw);
  if (value === undefined) return range.fallback;
  const parsed = z.coerce.number().int().min(range.min).max(range.max).safeParse(value);
  if (!/^\d+$/.test(value) || !parsed.success) {
    problems.push({
      name,
      problem: `must be a whole number between ${range.min} and ${range.max}`,
    });
    return range.fallback;
  }
  return parsed.data;
}

/** `TENSHI_API_TIMEOUT_MS`: milliseconds, 10000 by default. */
export const checkTimeout = (raw: string | undefined, problems: ConfigProblem[]): number =>
  checkWhole("TENSHI_API_TIMEOUT_MS", raw, { fallback: 10_000, min: 1000, max: 120_000 }, problems);

/** `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`: reverse proxies in front of the web, 1 by default. */
export const checkProxyHops = (raw: string | undefined, problems: ConfigProblem[]): number =>
  checkWhole("TENSHI_FRONTEND_TRUSTED_PROXY_HOPS", raw, { fallback: 1, min: 0, max: 10 }, problems);

/** `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`: how long the public price list is kept, 30 by default. */
export const checkPlansRevalidate = (raw: string | undefined, problems: ConfigProblem[]): number =>
  checkWhole(
    "TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS",
    raw,
    { fallback: 30, min: 1, max: 3600 },
    problems,
  );
