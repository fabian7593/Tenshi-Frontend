import type { Holder } from "./mark";

/**
 * What changed since a page was drawn, in the terms of the person who looks at it. The server answers it
 * (`GET /api/drawn-for`) and the window of the old tab says it. Pure module.
 */
export type Change =
  /** The same person works in another company now. */
  | { kind: "company"; company: string; canGoBack: boolean }
  /** The same person entered a company as support. */
  | { kind: "support"; company: string; canGoBack: boolean }
  /** The support visit this page belongs to is over. */
  | { kind: "support_ended" }
  /** The same person works in no company now (they left it, or it closed). */
  | { kind: "no_company" }
  /** Another account. */
  | { kind: "account"; person: string }
  /** There is no session. `here`: it was closed from this browser; otherwise it ran out or was closed elsewhere. */
  | { kind: "signed_out"; here: boolean }
  /** The server could not say what. */
  | { kind: "unknown" };

/** Whether one button can put the session back where the page was: same person, and not into a support visit. */
export function canGoBack(page: Holder, now: Holder): boolean {
  if (page.account !== now.account || page.support) return false;
  return page.company !== null || now.support;
}

/** What to tell the person of a page about who is signed in now. */
export function changeOf(
  page: Holder,
  now: Holder,
  names: { person: string; company: string | null },
): Change {
  if (page.account !== now.account) return { kind: "account", person: names.person };
  if (page.support && !now.support) return { kind: "support_ended" };
  if (names.company === null) return { kind: "no_company" };
  return {
    kind: now.support ? "support" : "company",
    company: names.company,
    canGoBack: canGoBack(page, now),
  };
}
