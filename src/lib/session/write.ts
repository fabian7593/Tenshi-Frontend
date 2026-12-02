import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "../config/server";
import {
  CHALLENGE_COOKIE,
  clearingCookieOptions,
  cookieName,
  LOCALE_COOKIE,
  OAUTH_COOKIE,
  PREFERENCE_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  sealedCookieOptions,
  THEME_COOKIE,
} from "./cookies";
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
  (await cookies()).set(
    cookieName(SESSION_COOKIE, config.secureOrigin),
    sealSession(data, config.sessionKeys, now),
    sealedCookieOptions(config.secureOrigin, cookieLifetimeSeconds(data, now)),
  );
}

export async function clearSessionCookie(): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(SESSION_COOKIE, config.secureOrigin),
    "",
    clearingCookieOptions(config.secureOrigin),
  );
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

const OAUTH_PENDING_SECONDS = 10 * 60;

/** Marks that this browser started a social sign-in (ten minutes). It holds no data. */
export async function writeOAuthPending(): Promise<void> {
  const config = getConfig();
  (await cookies()).set(
    cookieName(OAUTH_COOKIE, config.secureOrigin),
    "1",
    sealedCookieOptions(config.secureOrigin, OAUTH_PENDING_SECONDS),
  );
}

/** True when this browser started a social sign-in; the mark is removed either way (it works once). */
export async function consumeOAuthPending(): Promise<boolean> {
  const config = getConfig();
  const store = await cookies();
  const name = cookieName(OAUTH_COOKIE, config.secureOrigin);
  const present = store.get(name)?.value === "1";
  store.set(name, "", clearingCookieOptions(config.secureOrigin));
  return present;
}
