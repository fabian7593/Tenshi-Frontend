/** Areas a return path may point to (allow-list). Anything else falls back. */
export const RETURN_TO_PREFIXES = [
  "/app",
  "/org",
  "/platform",
  "/account",
  "/billing",
  "/credits",
  "/ai",
  "/reports",
  "/schedules",
  // The door of the links of the emails: it opens one of these in its company
  "/open",
] as const;

export const MAX_RETURN_TO_LENGTH = 512;

const FALLBACK = "/app";

/** True for characters that must never appear (controls, backslash, spaces that browsers may strip). */
const FORBIDDEN = /[\u0000-\u0020\u007f\\]/;

/**
 * A safe relative path to go back to after signing in, or `fallback`. Only paths of the allow-listed areas pass:
 * no scheme, no host, no `//`, no encoded slashes or backslashes in the path, no dot segments.
 */
export function safeReturnTo(
  raw: string | null | undefined,
  fallback: string = FALLBACK,
  prefixes: readonly string[] = RETURN_TO_PREFIXES,
): string {
  if (raw === null || raw === undefined || raw === "" || raw.length > MAX_RETURN_TO_LENGTH)
    return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || FORBIDDEN.test(raw)) return fallback;
  if (/%(00|0a|0d)/i.test(raw)) return fallback;

  let url: URL;
  try {
    url = new URL(raw, "http://return.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://return.invalid") return fallback;
  // The URL parser resolves dot segments; a path that needed it is not a plain link of the application
  const rawPath = raw.split(/[?#]/)[0] ?? "";
  // In the query an encoded slash is only text (`/open?to=%2Freports`): who reads it checks it again
  if (/%(2f|5c)/i.test(rawPath)) return fallback;
  if (rawPath.split("/").some((segment) => segment === "." || segment === "..")) return fallback;
  const allowed = prefixes.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
  );
  return allowed ? `${url.pathname}${url.search}` : fallback;
}

/**
 * `/sign-in?returnTo=...` with a checked return path; the plain sign-in path when there is nothing to return to. Asked from
 * the sign-in page itself (a request of the page that was left, which arrives late) it is the same address: the person
 * does not lose where they were going.
 */
export function buildSignInPath(returnTo: string | null | undefined): string {
  if (returnTo?.startsWith("/sign-in?") === true && !FORBIDDEN.test(returnTo)) return returnTo;
  const safe = safeReturnTo(returnTo, "");
  return safe === "" ? "/sign-in" : `/sign-in?returnTo=${encodeURIComponent(safe)}`;
}
