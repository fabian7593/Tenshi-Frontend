import { createHash } from "node:crypto";
import {
  needsRenewal,
  capReached,
  withTokens,
  type CompanyEndReason,
  type SessionData,
} from "./payload";

/** Answer of the backend to `POST /auth/refresh_token`, reduced to what the renewal needs. */
export type RefreshOutcome =
  | { kind: "ok"; accessToken: string; refreshToken: string }
  /**
   * The backend refused the refresh token (revoked, expired, reused): the session is over. `reason` is there when the
   * backend ended it on purpose because the company was suspended or closed.
   */
  | { kind: "rejected"; reason?: CompanyEndReason }
  /** The backend did not answer (network, timeout, 5xx, 429): the session is kept. */
  | { kind: "unavailable" };

/** Facts of the request that the refresh forwards to the backend. */
export interface RenewalContext {
  /** IP of the visitor, for the rate limits of the backend. */
  clientIp?: string;
}

export type RefreshFunction = (
  refreshToken: string,
  context: RenewalContext,
) => Promise<RefreshOutcome>;

export type RenewalOutcome =
  | { kind: "valid"; data: SessionData }
  | { kind: "renewed"; data: SessionData }
  | {
      kind: "ended";
      reason: "expired_absolute" | "expired_idle" | "refresh_rejected" | CompanyEndReason;
    }
  | { kind: "unavailable"; data: SessionData };

export interface RenewerOptions {
  refresh: RefreshFunction;
  now?: () => number;
  /**
   * After a renewal, a request that still carries the old refresh token (it was already in flight) gets the
   * new tokens instead of reusing the old token, which the backend would take as theft.
   */
  graceMs?: number;
  maxGraceEntries?: number;
}

export interface Renewer {
  ensureFresh(data: SessionData, context?: RenewalContext): Promise<RenewalOutcome>;
}

interface Granted {
  accessToken: string;
  refreshToken: string;
  until: number;
}

const fingerprint = (refreshToken: string): string =>
  createHash("sha256").update(refreshToken).digest("hex");

/**
 * Renews the access token when it has less than 60 seconds left. Concurrent calls with the same refresh token
 * share one call to the backend (single flight). Pure apart from the injected `refresh` and clock.
 */
export function createRenewer(options: RenewerOptions): Renewer {
  const now = options.now ?? Date.now;
  const graceMs = options.graceMs ?? 30_000;
  const maxEntries = options.maxGraceEntries ?? 1000;
  const inFlight = new Map<string, Promise<RefreshOutcome>>();
  const granted = new Map<string, Granted>();

  function pruneGranted(): void {
    const current = now();
    for (const [key, entry] of granted) {
      if (entry.until <= current) granted.delete(key);
    }
    while (granted.size > maxEntries) {
      const oldest = granted.keys().next();
      if (oldest.done) break;
      granted.delete(oldest.value);
    }
  }

  async function refreshOnce(
    key: string,
    refreshToken: string,
    context: RenewalContext,
  ): Promise<RefreshOutcome> {
    const existing = inFlight.get(key);
    if (existing !== undefined) return existing;
    const call = options.refresh(refreshToken, context).then(
      (outcome) => {
        if (outcome.kind === "ok") {
          pruneGranted();
          granted.set(key, {
            accessToken: outcome.accessToken,
            refreshToken: outcome.refreshToken,
            until: now() + graceMs,
          });
        }
        return outcome;
      },
      (): RefreshOutcome => ({ kind: "unavailable" }),
    );
    inFlight.set(key, call);
    try {
      return await call;
    } finally {
      inFlight.delete(key);
    }
  }

  async function ensureFresh(
    data: SessionData,
    context: RenewalContext = {},
  ): Promise<RenewalOutcome> {
    const current = now();
    const cap = capReached(data, current);
    if (cap !== null) return { kind: "ended", reason: cap };

    const key = fingerprint(data.rt);
    pruneGranted();
    const earlier = granted.get(key);
    if (earlier !== undefined) {
      return { kind: "renewed", data: withTokens(data, earlier, current) };
    }
    if (!needsRenewal(data, current)) return { kind: "valid", data };

    const outcome = await refreshOnce(key, data.rt, context);
    if (outcome.kind === "ok") return { kind: "renewed", data: withTokens(data, outcome, now()) };
    if (outcome.kind === "rejected")
      return { kind: "ended", reason: outcome.reason ?? "refresh_rejected" };
    return { kind: "unavailable", data };
  }

  return { ensureFresh };
}
