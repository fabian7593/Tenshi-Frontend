/** Cookies of Tenshi Frontend. Secure origins get the `__Host-` prefix (no Domain, Path=/, Secure). */

export const SESSION_COOKIE = "tenshi_session";
export const CHALLENGE_COOKIE = "tenshi_2fa";
export const LOCALE_COOKIE = "tenshi_locale";
export const THEME_COOKIE = "tenshi_theme";
/** Set when a social sign-in starts and required at its callback: a link made by someone else cannot sign you in. */
export const OAUTH_COOKIE = "tenshi_oauth";
/** The token of a company invitation the person opened before signing in; it waits for them on the welcome page. */
export const INVITATION_COOKIE = "tenshi_invitation";
/** An invitation lasts a week at most. */
export const INVITATION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
/** The plan (and price) a visitor chose on the price page: `code` or `code:price`. It waits for phase 2b.2 after the sign-up. */
export const PLAN_INTENT_COOKIE = "tenshi_plan";
/** A chosen plan waits a week at most, like an invitation. */
export const PLAN_INTENT_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
/** "1" when the person collapsed the sidebar to icons (a plain cookie: it holds no secret). */
export const SIDEBAR_COOKIE = "tenshi_sidebar";
/** The groups of the menu the person folded (`area.group`, comma separated; a plain cookie: it holds no secret). */
export const NAV_FOLDED_COOKIE = "tenshi_nav_folded";
/** The company and closing date whose closing notice the person hid (one cookie per company; ends on the closing day). */
export const CLOSING_HIDDEN_COOKIE = "tenshi_closing_hidden";
/**
 * Why a session ended (`suspended`, `closed` or `paused`) when the call that found out was not a page (the bell, the
 * wallet): the next sign-in page says it. It holds no secret and lasts five minutes.
 */
export const ENDED_COOKIE = "tenshi_ended";
export const ENDED_MAX_AGE_SECONDS = 5 * 60;
/**
 * "1" when the session was closed from this browser (sign out, leaving the company, deleting the account), until a new
 * one starts: an old tab can then say that another tab did it. Without it, the session ran out or was closed from
 * somewhere else. It holds no secret.
 */
export const SIGNED_OUT_COOKIE = "tenshi_signed_out";
export const SIGNED_OUT_MAX_AGE_SECONDS = 24 * 60 * 60;
/** Preference cookies (language, theme) last a year; they hold no secret. */
export const PREFERENCE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export const cookieName = (base: string, secure: boolean): string =>
  secure ? `__Host-${base}` : base;

export interface SealedCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
}

export function sealedCookieOptions(secure: boolean, maxAgeSeconds: number): SealedCookieOptions {
  return { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: maxAgeSeconds };
}

/** Options that remove a cookie (same attributes, expired). */
export function clearingCookieOptions(secure: boolean): SealedCookieOptions {
  return sealedCookieOptions(secure, 0);
}

/**
 * Header `Cookie` with one cookie replaced (or removed when `value` is null). The proxy uses it so that the
 * pages of the same request already see the renewed session.
 */
export function replaceCookieHeader(
  header: string | null,
  name: string,
  value: string | null,
): string {
  const kept = (header ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part !== "" && !part.startsWith(`${name}=`));
  if (value !== null) kept.push(`${name}=${value}`);
  return kept.join("; ");
}
