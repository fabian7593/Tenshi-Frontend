import type { CheckoutState } from "./state";

/**
 * What the checkout shows after the person pressed the button. One name per screen, so the text of each case is written
 * once and tested once (`checkout-result-rules.test.ts`).
 *
 * - `done`: the backend said `succeeded`. The only success there is.
 * - `refunded`: the payment was given back; neutral, never a success.
 * - `redirect`: on the way to the hosted page of the provider.
 * - `authenticate`: the bank asks the person to confirm the card (3-D Secure) inside the page.
 * - `embedded`: the provider's own form (or a framed page) is shown inside the page.
 * - `manual`: pay outside the web (a bank transfer) and upload the receipt.
 * - `unavailable`: the backend asked for something the web does not know (an unknown `next_action` type).
 * - `failed`: refused; the person may try again with a NEW key.
 * - `unknown`: the result is not known yet, so do NOT pay again. `blocked` is the same, answered by the `409` of the
 *   backend when another payment of the person has an unknown result.
 * - `waiting`: nothing for the person to do; the return page follows the payment.
 * - `trialUnavailable`: the free trial was already used (`409 trial_not_available`); nothing was charged.
 * - `nothingCharged`: it was free and it is not any more (or another tab did it): nothing was charged, look again.
 * - `lost`: no answer came back, so the payment may have been made; trying again sends the SAME key and the SAME data, so
 *   nothing is charged twice (the form keeps the attempt, even after a reload).
 * - `error`: the backend refused for another reason (its code is written by the form).
 */
export type ResultKind =
  | "none"
  | "done"
  | "refunded"
  | "redirect"
  | "authenticate"
  | "embedded"
  | "manual"
  | "unavailable"
  | "failed"
  | "unknown"
  | "blocked"
  | "waiting"
  | "trialUnavailable"
  | "nothingCharged"
  | "lost"
  | "error";

export function resultKindOf(state: CheckoutState | null): ResultKind {
  if (state === null) return "none";
  if (state.blocked === true) return "blocked";
  if (state.trialUnavailable === true) return "trialUnavailable";
  if (state.nothingCharged === true) return "nothingCharged";
  if (state.lost === true) return "lost";
  if (state.outcome !== undefined) return state.outcome.kind;
  return state.view === undefined && state.quota === undefined ? "none" : "error";
}

/** The form (methods and button) stays while the person can act on it; it goes once a result needs nothing more. */
export function formStays(kind: ResultKind): boolean {
  return ![
    "done",
    "refunded",
    "redirect",
    "authenticate",
    "embedded",
    "manual",
    "unknown",
    "blocked",
    "waiting",
    "trialUnavailable",
    "nothingCharged",
  ].includes(kind);
}
