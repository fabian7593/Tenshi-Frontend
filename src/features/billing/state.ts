import type { ErrorView } from "@/lib/api-error";
import type { ChangeQuote } from "./change-rules";
import type { CheckoutOutcome, PaymentView } from "./payment-rules";
import type { CouponProblem } from "./coupon-rules";
import type { BillingDetailsValues } from "./billing-details-rules";
import type { ProofView } from "./payment-list-rules";
import type { PriceView } from "./plan-rules";
import type { Target } from "./admin-rules";
import type { PlanOver } from "./plan-fit-rules";
import type { QuotaNotice } from "./quota";

/** Result of an action on a plan: done, or the codes of what failed (the screen writes its own text for them). */
export interface PlanState {
  ok?: true;
  view?: ErrorView;
  /** The plan that was saved. */
  plan?: { id: number; code: string };
}

/** Result of an action on a price. */
export interface PriceState {
  ok?: true;
  view?: ErrorView;
  /** The price that was saved, as the backend keeps it. */
  price?: PriceView;
}

/** Result of an action on the subscription (cancel, resume, undo a change, a change of the platform). */
export interface SubscriptionState {
  ok?: true;
  view?: ErrorView;
  /** Only after resuming: from now on the person pays the next period (its provider cannot charge it any more, or never did). */
  byHand?: boolean;
}

/** Result of starting a free trial: the day it ends. */
export interface TrialState {
  ok?: true;
  view?: ErrorView;
  /** The refusal was a quota of the plan: the screen draws `LimitReached` with it. */
  quota?: QuotaNotice;
  /** The plan does not fit what the company has (`409 plan_over_limit`): the screen draws `OverNotice`. */
  over?: PlanOver[];
  endsAt?: string;
}

/** Result of asking what a change of plan would do. */
export interface QuoteState {
  quote?: ChangeQuote;
  view?: ErrorView;
  quota?: QuotaNotice;
  over?: PlanOver[];
}

/** Result of a change of plan: when it applies and whether it waits for the end of the period. */
export interface ChangeState {
  ok?: true;
  view?: ErrorView;
  quota?: QuotaNotice;
  over?: PlanOver[];
  scheduled?: boolean;
  effectiveAt?: string;
}

/**
 * Result of the action that pays (buy, change, renew, trial with the card). The screen follows `outcome`; `lost` says
 * no answer came back (the same key is sent again); `blocked` is the `409` of the backend while another payment of the
 * person has an unknown result ("we are confirming, do not pay again"); `trialUnavailable` is `409 trial_not_available`.
 */
export interface CheckoutState {
  outcome?: CheckoutOutcome;
  /** When the plan paid runs to (ISO), for the success screen. */
  until?: string | null;
  /** The seats of the plan paid, only for a price per person: the success screen says how many people fit. */
  seats?: number | null;
  view?: ErrorView;
  lost?: true;
  blocked?: true;
  trialUnavailable?: true;
  /** What was free is not any more, or it was done in another tab: no money moved, and the page is read again. */
  nothingCharged?: true;
  quota?: QuotaNotice;
}

/** Result of reading a payment on the return page. */
export interface PaymentState {
  payment?: PaymentView;
  view?: ErrorView;
  /** The reference is not one of my payments. */
  notFound?: true;
}

/** Result of the search of who a gift goes to. */
export interface TargetsState {
  targets: Target[];
  view?: ErrorView;
}

/** Result of checking a coupon against a price: it is good (its code, cleaned), or the problem in words of the web. */
export interface CouponState {
  code?: string;
  problem?: CouponProblem;
}

/** Result of redeeming a coupon on its own. */
export interface RedeemState {
  ok?: true;
  problem?: CouponProblem;
}

/**
 * How a payment that was going to be canceled ended: `canceled`, or it was already `charged`, or its provider did not say
 * (`unknown`: it is being verified). With the last two the person must not pay again.
 */
export type CancelEnd = "canceled" | "charged" | "unknown";

/** Result of canceling a payment that was waiting. */
export interface CancelPaymentState {
  end?: CancelEnd;
  view?: ErrorView;
}

/** Result of saving the billing details: the values as the backend keeps them, or the codes of what is wrong. */
export interface BillingDetailsState {
  ok?: true;
  view?: ErrorView;
  values?: BillingDetailsValues;
}

/** Result of reading a proof after an upload (the screen shows what the backend kept). */
export interface ProofState {
  proof?: ProofView;
  view?: ErrorView;
}
