import type { CheckoutState } from "./state";

/**
 * What the checkout shows after the person pressed the button. One name per screen, so the text of each case is written
 * once and tested once (`checkout-result-rules.test.ts`).
 *
 * - `done`: the backend said `succeeded`. The only success there is.
 * - `refunded`: the payment was given back; neutral, never a success.
 * - `redirect`: on the way to the hosted page of the provider.
 * - `unavailable`: the backend asked for something this web cannot do yet (TODO(2c): 3-D Secure, embedded, transfer).
 * - `failed`: refused; the person may try again with a NEW key.
 * - `unknown`: the result is not known yet, so do NOT pay again. `blocked` is the same, answered by the `409` of the
 *   backend when another payment of the person has an unknown result.
 * - `waiting`: nothing for the person to do; the return page follows the payment.
 * - `trialUnavailable`: the free trial was already used (`409 trial_not_available`); nothing was charged.
 * - `lost`: no answer came back, so the payment may have been made; trying again sends the SAME key and the SAME data, so
 *   nothing is charged twice (the form keeps the attempt, even after a reload).
 * - `error`: the backend refused for another reason (its code is written by the form).
 */
export type ResultKind =
  | "none"
  | "done"
  | "refunded"
  | "redirect"
  | "unavailable"
  | "failed"
  | "unknown"
  | "blocked"
  | "waiting"
  | "trialUnavailable"
  | "lost"
  | "error";

export function resultKindOf(state: CheckoutState | null): ResultKind {
  if (state === null) return "none";
  if (state.blocked === true) return "blocked";
  if (state.trialUnavailable === true) return "trialUnavailable";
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
    "unknown",
    "blocked",
    "waiting",
    "trialUnavailable",
  ].includes(kind);
}
