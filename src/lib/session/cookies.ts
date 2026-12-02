/** Cookies of Tenshi Frontend. Secure origins get the `__Host-` prefix (no Domain, Path=/, Secure). */

export const SESSION_COOKIE = "tenshi_session";
export const CHALLENGE_COOKIE = "tenshi_2fa";
export const LOCALE_COOKIE = "tenshi_locale";
export const THEME_COOKIE = "tenshi_theme";
/** Set when a social sign-in starts and required at its callback: a link made by someone else cannot sign you in. */
export const OAUTH_COOKIE = "tenshi_oauth";
/** "1" when the person collapsed the sidebar to icons (a plain cookie: it holds no secret). */
export const SIDEBAR_COOKIE = "tenshi_sidebar";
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
