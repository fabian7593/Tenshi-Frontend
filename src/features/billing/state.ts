import type { ErrorView } from "@/lib/api-error";
import type { ChangeQuote } from "./change-rules";
import type { PriceView } from "./plan-rules";
import type { Target } from "./admin-rules";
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
}

/** Result of starting a free trial: the day it ends. */
export interface TrialState {
  ok?: true;
  view?: ErrorView;
  /** The refusal was a quota of the plan: the screen draws `LimitReached` with it. */
  quota?: QuotaNotice;
  endsAt?: string;
}

/** Result of asking what a change of plan would do. */
export interface QuoteState {
  quote?: ChangeQuote;
  view?: ErrorView;
  quota?: QuotaNotice;
}

/** Result of a change of plan: when it applies and whether it waits for the end of the period. */
export interface ChangeState {
  ok?: true;
  view?: ErrorView;
  quota?: QuotaNotice;
  scheduled?: boolean;
  effectiveAt?: string;
}

/** Result of the search of who a gift goes to. */
export interface TargetsState {
  targets: Target[];
  view?: ErrorView;
}
