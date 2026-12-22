import { safeReturnTo } from "@/lib/security/return-to";

/**
 * The gate of the terms: when the backend says the person has not accepted the current version of a required text
 * (`consents_missing` of `GET /me/context`: a social sign-up brings none, and a project that publishes a new version asks
 * again), the app pages wait behind one screen (`/accept-terms`). The decision is made ON THE SERVER, for every request
 * that reaches a page (a first visit and a step made inside the app alike): the page is not run, so none of its data is
 * produced or sent. The person can still reach their account (to see or erase their data, which the privacy law wants
 * possible without accepting), sign out, read the texts, and finish a payment that was left half way. Pure module.
 */

/** Where the gate lives. */
export const GATE_PATH = "/accept-terms";

/**
 * The pages that stay open while a consent is missing: the gate itself, the account area (it holds privacy and the
 * sign-out) and the page where a payment comes back (a payment left half way must be able to be confirmed). The texts
 * (`/terms`, `/privacy`) are public pages outside the app and never wait.
 */
const OPEN_PREFIXES: readonly string[] = [GATE_PATH, "/account", "/billing/return"];

/** Whether the gate covers this page. */
export function gateCovers(pathname: string): boolean {
  return !OPEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Where an account that works in no company yet creates one or joins one (multi mode). */
export const WELCOME_PATH = "/welcome";

/**
 * The pages that stay open for an account that works in no company yet: its whole account (profile, password, two-step
 * sign-in, sessions, preferences, privacy, deleting it), the page to create or join a company, the gate of the terms,
 * and what is not a page of the app (the routes of the server, the return of a social sign-in). Everything else of the
 * app waits behind `/welcome`.
 */
const NO_COMPANY_OPEN_PREFIXES: readonly string[] = [
  "/account",
  WELCOME_PATH,
  GATE_PATH,
  "/api",
  "/oauth",
];

/** Whether a page needs a company first (for an account that has none). */
export function companyGateCovers(pathname: string): boolean {
  return !NO_COMPANY_OPEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** The path of the request (what the proxy wrote: path and query) without its query. */
export const pathOfRequest = (raw: string | null): string => (raw ?? "/").split(/[?#]/)[0] ?? "/";

/** The address of the gate for a person who asked for `requested`: after accepting, they go there. */
export function gateAddress(requested: string | null): string {
  const back = safeReturnTo(requested);
  return `${GATE_PATH}?returnTo=${encodeURIComponent(back)}`;
}

/** The consents to send: the ones the backend named (type and version) that the person ticked. `null` = one is not ticked. */
export function acceptedConsents(
  missing: readonly { type: string; version: string }[],
  isTicked: (type: string) => boolean,
): { type: string; version: string }[] | null {
  if (missing.length === 0 || !missing.every(({ type }) => isTicked(type))) return null;
  return missing.map(({ type, version }) => ({ type, version }));
}
