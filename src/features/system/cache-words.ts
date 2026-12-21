/**
 * The parts of the cache the backend keeps (`GET /cache/stats`), named in words. A part that a module of the project
 * added is shown as "other" with its own name.
 */
export const KNOWN_CACHE_PARTS = [
  "ai",
  "prompts",
  "subscription_metrics",
  "udc",
  "permissions",
  "plans",
  "credit_action_prices",
  "default",
] as const;
export type CachePartKey = (typeof KNOWN_CACHE_PARTS)[number] | "other";

export const cachePartKey = (name: string): CachePartKey =>
  (KNOWN_CACHE_PARTS as readonly string[]).includes(name) ? (name as CachePartKey) : "other";

/** The share of reads that found the answer ready, as a whole percent (0 without reads). */
export const hitPercent = (hits: number, misses: number): number =>
  hits + misses === 0 ? 0 : Math.round((hits / (hits + misses)) * 100);
