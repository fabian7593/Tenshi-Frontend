import type { ErrorView } from "@/lib/api-error";

/**
 * The rules of coupons at the checkout. The web never works out a discount: the quote of the backend
 * (`GET /me/coupons/quote`) says what the coupon takes off and what the first charge is. A coupon that cannot be used
 * answers with a code (`data.reason`), and the web writes its own text for each one.
 */

export interface CouponQuote {
  code: string;
  currency: string;
  /** The price before the coupon (minor units). */
  price: number;
  /** What the coupon takes off the first charge. */
  discountAmount: number;
  /** What the first charge is: the price minus the discount. */
  total: number;
  discount: {
    type: "percent" | "amount";
    percentOff: number | null;
    amountOff: number | null;
    duration: "once" | "repeating" | "forever";
    /** For how many charges the discount lasts; `null`: every charge. */
    charges: number | null;
  };
}

/** The problems a coupon can have, from the codes of the backend. Anything else reads as `invalid` or `unavailable`. */
export const COUPON_PROBLEMS = [
  /** The code does not exist (or was deleted). */
  "not_found",
  /** Archived or expired. */
  "not_redeemable",
  /** No places left, or the person already used it as many times as allowed. */
  "limit_reached",
  /** It is for other plans or prices. */
  "not_applicable",
  /** The code is not a code (empty, too long, wrong characters). */
  "invalid",
  "tooMany",
  "forbidden",
  "unavailable",
] as const;
export type CouponProblem = (typeof COUPON_PROBLEMS)[number];

export function couponProblemOf(view: ErrorView): CouponProblem {
  if (view.kind === "tooMany") return "tooMany";
  if (view.kind === "forbidden") return "forbidden";
  if (view.kind === "unavailable") return "unavailable";
  const reason = view.reason;
  if (
    reason === "not_found" ||
    reason === "not_redeemable" ||
    reason === "limit_reached" ||
    reason === "not_applicable"
  )
    return reason;
  // A `404` with no reason is not an unknown code (that one says `not_found`): the coupons are off in this backend
  return view.kind === "notFound" ? "unavailable" : "invalid";
}

const CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;

/** The code the person typed, cleaned (spaces out, upper case: the backend does not care about case), or `null`. */
export function cleanCouponCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The coupon of the purchase on the screen: its code, and what it does (`null`: the backend did not say now). */
export interface AppliedCoupon {
  code: string;
  quote: CouponQuote | null;
}
