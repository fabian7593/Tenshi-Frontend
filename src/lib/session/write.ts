import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "../config/server";
import { oauthReturnPath, type OAuthReturnPath } from "../config/oauth";
import {
  CHALLENGE_COOKIE,
  clearingCookieOptions,
  cookieName,
  CLOSING_HIDDEN_COOKIE,
  INVITATION_COOKIE,
  INVITATION_MAX_AGE_SECONDS,
  LOCALE_COOKIE,
  OAUTH_COOKIE,
  PLAN_INTENT_COOKIE,
  PLAN_INTENT_MAX_AGE_SECONDS,
  PREFERENCE_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  SIGNED_OUT_COOKIE,
  SIGNED_OUT_MAX_AGE_SECONDS,
  sealedCookieOptions,
  THEME_COOKIE,
} from "./cookies";
import { decodeIntent, encodeIntent, type PlanIntent } from "./plan-intent";
import { cookieLifetimeSeconds, sealSession, type SessionData } from "./payload";
import {
  CHALLENGE_TTL_SECONDS,
  openChallenge,
  sealChallenge,
  type TwoFactorChallenge,
} from "./two-factor";

/** Writers of the cookies of the web, for Server Actions and route handlers (never for rendering). */

/** Seals the session and sets its cookie (`httpOnly`, `SameSite=Lax`, `Secure` and `__Host-` on https). */
export async function writeSessionCookie(data: SessionData): Promise<void> {
  const config = getConfig();
  const now = Date.now();
  const jar = await cookies();
  jar.set(
    cookieName(SESSION_COOKIE, config.secureOrigin),
    sealSession(data, config.sessionKeys, now),
    sealedCookieOptions(config.secureOrigin, cookieLifetimeSeconds(data, now)),
  );
  const signedOut = cookieName(SIGNED_OUT_COOKIE, config.secureOrigin);
  if (jar.get(signedOut) !== undefined)
    jar.set(signedOut, "", clearingCookieOptions(config.secureOrigin));
}

/** Closes the session of this browser and leaves the mark that it was closed from here (`closedHere`). */
export async function clearSessionCookie(): Promise<void> {
  const config = getConfig();
  const jar = await cookies();
  jar.set(
    cookieName(SESSION_COOKIE, config.secureOrigin),
    "",
    clearingCookieOptions(config.secureOrigin),
  );
  jar.set(
    cookieName(SIGNED_OUT_COOKIE, config.secureOrigin),
    "1",
    sealedCookieOptions(config.secureOrigin, SIGNED_OUT_MAX_AGE_SECONDS),
  );
}

/** Whether the last session of this browser was closed from it. `false`: it ran out, or it was closed elsewhere. */
export async function closedHere(): Promise<boolean> {
  const name = cookieName(SIGNED_OUT_COOKIE, getConfig().secureOrigin);
  return (await cookies()).get(name)?.value === "1";
}

/** Keeps the 2FA challenge for five minutes, sealed. No password and no code. */
export async function writeChallengeCookie(challenge: TwoFactorChallenge): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(CHALLENGE_COOKIE, config.secureOrigin),
    sealChallenge(challenge, config.sessionKeys, Date.now()),
    sealedCookieOptions(config.secureOrigin, CHALLENGE_TTL_SECONDS),
  );
}

/** The pending 2FA challenge, or null when there is none, it expired or it does not open. */
export async function readChallengeCookie(): Promise<TwoFactorChallenge | null> {
  const config = getConfig();
  const sealed = (await cookies()).get(cookieName(CHALLENGE_COOKIE, config.secureOrigin))?.value;
  if (sealed === undefined) return null;
  const opened = openChallenge(sealed, config.sessionKeys, Date.now());
  return opened.ok ? opened.value : null;
}

export async function clearChallengeCookie(): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(CHALLENGE_COOKIE, config.secureOrigin),
    "",
    clearingCookieOptions(config.secureOrigin),
  );
}

/** Language and theme are not secret: the page reads them on the server to render the right text and colors. */
async function writePreferenceCookie(name: string, value: string): Promise<void> {
  const config = getConfig();
  (await cookies()).set(name, value, {
    httpOnly: false,
    sameSite: "lax",
    secure: config.secureOrigin,
    path: "/",
    maxAge: PREFERENCE_MAX_AGE_SECONDS,
  });
}

export const writeLocaleCookie = (locale: string): Promise<void> =>
  writePreferenceCookie(LOCALE_COOKIE, locale);

export const writeThemeCookie = (theme: string): Promise<void> =>
  writePreferenceCookie(THEME_COOKIE, theme);

/**
 * Keeps in this browser the theme of the account that signs in. The backend says "system" also of who never chose one: a browser
 * with no choice of its own goes on with the one of the app (`THEME.MODE`).
 */
export async function keepThemeOfAccount(theme: string): Promise<void> {
  if (theme === "system" && (await cookies()).get(THEME_COOKIE) === undefined) return;
  await writeThemeCookie(theme);
}

/** Keeps the token of an invitation the person opened (it is used once, by the welcome page). */
export async function writeInvitationToken(token: string): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(INVITATION_COOKIE, config.secureOrigin),
    token,
    sealedCookieOptions(config.secureOrigin, INVITATION_MAX_AGE_SECONDS),
  );
}

/** The token of the pending invitation, or null. */
export async function readInvitationToken(): Promise<string | null> {
  const config = getConfig();
  const value = (await cookies()).get(cookieName(INVITATION_COOKIE, config.secureOrigin))?.value;
  return value === undefined || value === "" ? null : value;
}

export async function clearInvitationToken(): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(INVITATION_COOKIE, config.secureOrigin),
    "",
    clearingCookieOptions(config.secureOrigin),
  );
}

/** Keeps the plan the visitor chose on the price page, until the screen that chooses the plan uses it (a week at most). */
export async function writePlanIntent(intent: PlanIntent): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(PLAN_INTENT_COOKIE, config.secureOrigin),
    encodeIntent(intent),
    sealedCookieOptions(config.secureOrigin, PLAN_INTENT_MAX_AGE_SECONDS),
  );
}

/** The plan was used (the screen that chooses it opened with it): the cookie is not needed any more. */
export async function clearPlanIntent(): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(PLAN_INTENT_COOKIE, config.secureOrigin),
    "",
    clearingCookieOptions(config.secureOrigin),
  );
}

/** The plan the visitor chose, or null (also when the cookie holds anything but what `writePlanIntent` writes). */
export async function readPlanIntent(): Promise<PlanIntent | null> {
  const config = getConfig();
  return decodeIntent(
    (await cookies()).get(cookieName(PLAN_INTENT_COOKIE, config.secureOrigin))?.value,
  );
}

const OAUTH_PENDING_SECONDS = 10 * 60;

/** What the browser kept when it started a social sign-in or a link (see `writeOAuthPending`). */
export type OAuthPending =
  | {
      kind: "login";
      /** The random value that ties the login to this browser (sent again to the exchange). */
      clientState: string;
      /** The page the person came from (closed list), or null for the plain sign-in. */
      returnTo: OAuthReturnPath | null;
    }
  | { kind: "link" };

/** The value of `client_state` the backend accepts: 16 to 128 URL-safe characters. */
export const CLIENT_STATE = /^[A-Za-z0-9._~-]{16,128}$/;

/** Reads the value of the cookie; anything that is not exactly what `writeOAuthPending` writes is `null`. */
export function parseOAuthPending(raw: string | undefined): OAuthPending | null {
  if (raw === undefined || raw === "" || raw.length > 400) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const item = value as Record<string, unknown>;
  if (item.k === "link") return { kind: "link" };
  if (item.k !== "login" || typeof item.s !== "string" || !CLIENT_STATE.test(item.s)) return null;
  return {
    kind: "login",
    clientState: item.s,
    returnTo: oauthReturnPath(typeof item.r === "string" ? item.r : null),
  };
}

/**
 * Marks that this browser started a social sign-in or a link (ten minutes, httpOnly, works once). A login keeps the
 * `client_state` that ties it to this browser and the page it came from; a link only says that it is a link.
 */
export async function writeOAuthPending(pending: OAuthPending): Promise<void> {
  const config = getConfig();
  const value =
    pending.kind === "link"
      ? { k: "link" }
      : { k: "login", s: pending.clientState, r: pending.returnTo ?? undefined };
  (await cookies()).set(
    cookieName(OAUTH_COOKIE, config.secureOrigin),
    JSON.stringify(value),
    sealedCookieOptions(config.secureOrigin, OAUTH_PENDING_SECONDS),
  );
}

/** What this browser started (or null); the mark is removed either way (it works once). */
export async function consumeOAuthPending(): Promise<OAuthPending | null> {
  const config = getConfig();
  const store = await cookies();
  const name = cookieName(OAUTH_COOKIE, config.secureOrigin);
  const pending = parseOAuthPending(store.get(name)?.value);
  store.set(name, "", clearingCookieOptions(config.secureOrigin));
  return pending;
}

/** Cookie of the hidden closing notice of one company; the id is reduced to safe characters for the name. */
export const closingHiddenName = (organizationId: string, secure: boolean): string =>
  cookieName(`${CLOSING_HIDDEN_COOKIE}_${organizationId.replace(/[^A-Za-z0-9_-]/g, "")}`, secure);

/** Remembers the closing date whose notice was hidden, until the closing day (the server reads it, no flicker). */
export async function writeClosingHidden(
  organizationId: string,
  closesAt: string,
  stamp: string,
): Promise<void> {
  const config = getConfig();
  (await cookies()).set(closingHiddenName(organizationId, config.secureOrigin), stamp, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureOrigin,
    path: "/",
    expires: new Date(closesAt),
  });
}

/** The stamp of the closing date that the person hid for this company, or null. */
export async function readClosingHidden(organizationId: string): Promise<string | null> {
  const config = getConfig();
  const value = (await cookies()).get(
    closingHiddenName(organizationId, config.secureOrigin),
  )?.value;
  return value === undefined || value === "" ? null : value;
}
