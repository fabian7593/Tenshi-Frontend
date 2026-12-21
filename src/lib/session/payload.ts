import { z } from "zod";
import { CLAIM } from "./claims";
import { err, ok, type Result } from "../result";
import { seal, unseal, type SealKey, type UnsealError } from "./seal";

/** Limits of a session. The backend decides the lifetime of the refresh token; these are the web's own caps. */
export const SESSION_LIMITS = {
  /** A session never lives longer than this since sign-in. */
  absoluteSeconds: 30 * 24 * 60 * 60,
  /** A session unused for this long ends. */
  idleSeconds: 7 * 24 * 60 * 60,
  /** The access token is renewed when it has less than this left. */
  renewBeforeSeconds: 60,
  /** The activity mark is written at most this often (avoids rewriting the cookie on every request). */
  touchEverySeconds: 5 * 60,
} as const;

/** What the sealed cookie holds. Never a password or a 2FA code (constitution II.3). */
export const sessionDataSchema = z.object({
  v: z.literal(1),
  /** Session id of the backend (claim `sid` of the access token), when it has one. */
  sid: z.string().nullable(),
  /** Access token. */
  at: z.string().min(1),
  /** Refresh token (the newest one: it rotates). */
  rt: z.string().min(1),
  /** Expiry of the access token, epoch seconds. */
  atExp: z.number(),
  /** Sign-in time, epoch milliseconds (base of the absolute cap). */
  created: z.number(),
  /** Last activity, epoch milliseconds (base of the idle cap). */
  seen: z.number(),
  /** Language preference of the user, when known. */
  locale: z.string().max(16).optional(),
});
export type SessionData = z.infer<typeof sessionDataSchema>;

export type SessionError = UnsealError | "invalid" | "expired_absolute" | "expired_idle";

/**
 * Why the backend ended a session on purpose, when it says so (`data.reason` of the `401` of the refresh): the company
 * the person was working in was suspended or closed by the platform, or it is a client space its agency paused
 * (backend 2.1p). Any other refusal carries no reason.
 */
export const COMPANY_END_REASONS = [
  "organization_suspended",
  "organization_closed",
  "workspace_paused",
] as const;
export type CompanyEndReason = (typeof COMPANY_END_REASONS)[number];

export const isCompanyEndReason = (value: unknown): value is CompanyEndReason =>
  (COMPANY_END_REASONS as readonly unknown[]).includes(value);

/**
 * Why the backend closed a session on purpose (`data.reason` of the `401` of its token): from another device of the
 * person, by an administrator, a new password, or a suspended account. The sign-in page says it (`?ended=`).
 */
export const SESSION_END_NOTICES = [
  "session_closed",
  "session_closed_by_admin",
  "password_changed",
  "account_suspended",
] as const;
export type SessionEndNotice = (typeof SESSION_END_NOTICES)[number];

export const isSessionEndNotice = (value: unknown): value is SessionEndNotice =>
  (SESSION_END_NOTICES as readonly unknown[]).includes(value);

/** The notice of the sign-in page for a session that ended because of its company (`?support=`), or `null`. */
export function endNoticeOf(reason: string): "suspended" | "closed" | "paused" | null {
  if (reason === "organization_suspended") return "suspended";
  if (reason === "organization_closed") return "closed";
  if (reason === "workspace_paused") return "paused";
  return null;
}

/** Claims of the access token that the web reads (the signature is checked by the backend, not here). */
export interface TokenClaims {
  exp: number | null;
  sid: string | null;
  /** The account (`id`). */
  account: string | null;
  /** The company the person works in (`org`). */
  org: string | null;
  /** The token is of a support visit of the platform (`sup`). */
  support: boolean;
}

const claimsSchema = z.object({
  [CLAIM.expires]: z.number().optional(),
  [CLAIM.session]: z.union([z.string(), z.number()]).optional(),
  [CLAIM.account]: z.union([z.string(), z.number()]).optional(),
  [CLAIM.company]: z.string().optional(),
  [CLAIM.support]: z.object({}).optional(),
});

/** Reads the claims of a JWT without verifying it: only for expiry and ids, never to trust the user. */
export function readClaims(token: string): TokenClaims {
  const empty: TokenClaims = { exp: null, sid: null, account: null, org: null, support: false };
  const payload = token.split(".")[1];
  if (payload === undefined) return empty;
  try {
    const parsed = claimsSchema.safeParse(
      JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
    );
    if (!parsed.success) return empty;
    const { id, org, sup } = parsed.data;
    return {
      exp: parsed.data.exp ?? null,
      sid: parsed.data.sid === undefined ? null : String(parsed.data.sid),
      account: id === undefined ? null : String(id),
      org: org ?? null,
      support: sup !== undefined,
    };
  } catch {
    return empty;
  }
}

/** Without an `exp` claim the token is treated as short lived. */
const FALLBACK_TOKEN_SECONDS = 5 * 60;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export function createSessionData(tokens: Tokens, now: number, locale?: string): SessionData {
  const claims = readClaims(tokens.accessToken);
  return {
    v: 1,
    sid: claims.sid,
    at: tokens.accessToken,
    rt: tokens.refreshToken,
    atExp: claims.exp ?? Math.floor(now / 1000) + FALLBACK_TOKEN_SECONDS,
    created: now,
    seen: now,
    ...(locale === undefined ? {} : { locale }),
  };
}

/** The same session with the tokens of a renewal (the sign-in time does not change). */
export function withTokens(data: SessionData, tokens: Tokens, now: number): SessionData {
  const claims = readClaims(tokens.accessToken);
  return {
    ...data,
    sid: claims.sid ?? data.sid,
    at: tokens.accessToken,
    rt: tokens.refreshToken,
    atExp: claims.exp ?? Math.floor(now / 1000) + FALLBACK_TOKEN_SECONDS,
    seen: now,
  };
}

export function needsRenewal(data: SessionData, now: number): boolean {
  return data.atExp - now / 1000 < SESSION_LIMITS.renewBeforeSeconds;
}

/** Which cap, if any, has ended the session. */
export function capReached(
  data: SessionData,
  now: number,
): "expired_absolute" | "expired_idle" | null {
  if (now - data.created >= SESSION_LIMITS.absoluteSeconds * 1000) return "expired_absolute";
  if (now - data.seen >= SESSION_LIMITS.idleSeconds * 1000) return "expired_idle";
  return null;
}

/** True when the activity mark is old enough to be written again. */
export function shouldTouch(data: SessionData, now: number): boolean {
  return now - data.seen >= SESSION_LIMITS.touchEverySeconds * 1000;
}

export function touch(data: SessionData, now: number): SessionData {
  return { ...data, seen: now };
}

/** Seconds the cookie may live: until the nearest cap. */
export function cookieLifetimeSeconds(data: SessionData, now: number): number {
  const untilAbsolute = data.created + SESSION_LIMITS.absoluteSeconds * 1000 - now;
  const untilIdle = data.seen + SESSION_LIMITS.idleSeconds * 1000 - now;
  return Math.max(1, Math.floor(Math.min(untilAbsolute, untilIdle) / 1000));
}

export function sealSession(data: SessionData, keys: readonly SealKey[], now: number): string {
  return seal("session", data, { keys, now, ttlSeconds: cookieLifetimeSeconds(data, now) });
}

export interface OpenedSession {
  data: SessionData;
  /** Sealed with an old key: write it again. */
  rotated: boolean;
}

/** Opens the session cookie and applies the caps. */
export function openSession(
  value: string,
  keys: readonly SealKey[],
  now: number,
): Result<OpenedSession, SessionError> {
  const opened = unseal("session", value, { keys, now });
  if (!opened.ok) return err(opened.error);
  const parsed = sessionDataSchema.safeParse(opened.value.data);
  if (!parsed.success) return err("invalid");
  const cap = capReached(parsed.data, now);
  if (cap !== null) return err(cap);
  return ok({ data: parsed.data, rotated: opened.value.rotated });
}
