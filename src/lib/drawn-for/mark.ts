/**
 * Who a page was drawn for: the account, the company it works in and whether it is a support visit.
 *
 * The session is ONE cookie shared by every tab of the browser, so a tab may keep showing Acme after another tab went to
 * Globex. Every page carries the mark of whom it was drawn for, the browser sends it with every request to this web
 * (`browser.ts`), and the proxy compares it with the session before anything runs (`doorFor`). One document, one holder:
 * nothing is read, written or charged for a company the person is not looking at (specs/110, section 20).
 *
 * The mark is not a secret and opens nothing: the person could read it in their own page. It only says "this page shows
 * the company 3f2a…". Pure module: the browser, the proxy and the pages use it.
 */

/** The mark: a request header, an answer header (`CHANGED`) and the attribute `data-drawn-for` of `<html>`. */
export const DRAWN_FOR_HEADER = "x-tenshi-drawn-for";
/** The same mark in the address of a file: a link to download cannot carry a header. */
export const DRAWN_FOR_PARAM = "drawn_for";
/** The question "who is signed in now?" and the way back to the company of the page. Any page may ask it. */
export const DRAWN_FOR_PATH = "/api/drawn-for";
/** The mark of a page drawn with nobody signed in. */
export const SIGNED_OUT = "-";
/** What `DRAWN_FOR_HEADER` says in the answer to a page of somebody else. */
export const CHANGED = "changed";
/**
 * The document has the policy of the checkout, the one that opens the domains of the payment providers (`data-pays` of
 * `<html>`, sent back with each request). The policy belongs to the document, not to the address that is on screen.
 */
export const PAYS_HEADER = "x-tenshi-pays";

export interface Holder {
  account: string;
  company: string | null;
  support: boolean;
}

/** The mark that names a holder: `account/company`, with `/support` in a support visit. */
export const writeMark = ({ account, company, support }: Holder): string =>
  [account, company ?? "", ...(support ? ["support"] : [])].map(encodeURIComponent).join("/");

const MARK = /^[\w.!~*'()%-]*\/[\w.!~*'()%-]*(\/support)?$/;
const MAX_LENGTH = 300;

/** Reads a mark that came with a request; `null` when it is missing or it is not a mark. */
export function readMark(value: string | null): string | null {
  if (value === null || value.length > MAX_LENGTH) return null;
  return value === SIGNED_OUT || MARK.test(value) ? value : null;
}

/** Whom a mark names; `null` for a page with nobody signed in. */
export function holderOf(mark: string | null): Holder | null {
  if (mark === null || mark === SIGNED_OUT) return null;
  const [account = "", company = "", support] = mark.split("/").map(decodeURIComponent);
  return { account, company: company === "" ? null : company, support: support === "support" };
}

/**
 * The routes of the app that answer a file (or a stream of data) instead of a page. A page draws itself for whoever is
 * signed in; a file says nothing of whom it belongs to, so its address must bring the mark (`FileLink`, or the header
 * that `fetch` adds). A test fails when a new route of this kind is not here.
 */
const FILE_ROUTES: readonly RegExp[] = [
  /^\/account\/ai\/csv$/,
  /^\/account\/privacy\/export$/,
  // The steps of a run of an agent, live (step 5): the screen asks with `fetch`, which brings the mark
  /^\/ai\/runs\/[^/]+\/events$/,
  /^\/billing\/receipts\/[^/]+\/pdf$/,
  // The rows with errors of an import, as a CSV (phase 4)
  /^\/imports\/[^/]+\/errors$/,
  /^\/org\/ai\/usage\/csv$/,
  /^\/platform\/ai\/usage\/csv$/,
  /^\/platform\/metrics\/csv$/,
  /^\/platform\/payments\/[^/]+\/receipt$/,
  /^\/platform\/payments\/[^/]+\/proofs\/[^/]+$/,
];

export const isFileRoute = (pathname: string): boolean =>
  FILE_ROUTES.some((route) => route.test(pathname));

/** The address of a file with the mark of the page that links it. */
export function fileAddress(href: string, mark: string): string {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}${DRAWN_FOR_PARAM}=${encodeURIComponent(mark)}`;
}

/**
 * - `open`: go on.
 * - `signed-out`: go on, but without the session: the page was drawn for a visitor (a sign-in page left open).
 * - `new-document`: somebody signed in or out since, or the page has a policy of its own (the checkout): the browser asks
 *   for the whole page, and it is the right one.
 * - `shut`: the page is of another company or account. Nothing runs; the person is told.
 */
export type Door = "open" | "signed-out" | "new-document" | "shut";

export interface DoorRequest {
  method: string;
  pathname: string;
  /** The mark the request brought (`readMark`). */
  drawnFor: string | null;
  /** Nobody in this web asked for it: a typed address, a bookmark, or the link of an email. */
  fromOutside?: boolean;
  /** The address has a policy of its own (the checkout) and the document that asks does not have it. */
  needsPolicy?: boolean;
}

/** Whether a request may go on, given the mark of the session that is signed in now. Closed unless it is clearly right. */
export function doorFor(
  { method, pathname, drawnFor, fromOutside = false, needsPolicy = false }: DoorRequest,
  now: string,
): Door {
  const reads = method === "GET" || method === "HEAD";
  if (pathname === DRAWN_FOR_PATH) return "open";
  if (drawnFor === now) return reads && needsPolicy ? "new-document" : "open";
  if (!reads) {
    // Nobody is signed in: there is nothing of anybody to touch, and the action sends the person to sign in
    if (now === SIGNED_OUT) return "open";
    return drawnFor === SIGNED_OUT ? "signed-out" : "shut";
  }
  const file = isFileRoute(pathname);
  // The browser asks for a whole document, and it draws itself for whoever is signed in now. A file cannot: without the
  // mark it is given only when no page of this web asked for it, because then there is no page to be wrong
  if (drawnFor === null && (!file || fromOutside)) return "open";
  if (now === SIGNED_OUT) return file ? "open" : "new-document";
  return drawnFor === SIGNED_OUT && !file ? "new-document" : "shut";
}
