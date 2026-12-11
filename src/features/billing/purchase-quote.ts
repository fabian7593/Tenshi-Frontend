/**
 * What buying a plan costs, worked out by the backend before anything is paid (`GET /me/subscription/quote`): the same
 * checks, sum and dates as the purchase. The web writes these numbers and never works one out.
 */
export interface PurchaseQuote {
  planCode: string;
  priceId: number;
  currency: string;
  /** What ONE seat costs with a price per person, else the price. Every amount is in minor units. */
  unitAmount: number;
  /** The seats; `null`: the price is not per person. */
  seats: number | null;
  /** Before anything is taken off. */
  subtotal: number;
  /** What the coupon takes off, and its code: one redeemed before, or the one that was asked for. */
  discount: number;
  couponCode: string | null;
  /** What the balance of the owner pays. */
  credit: number;
  /** What is paid now: 0 with a free trial. */
  total: number;
  /** It is the price the account already has: one more period after this one. `false`: the plan starts now. */
  renewsCurrent: boolean;
  periodStart: string;
  /** `null`: the plan is for life. */
  periodEnd: string | null;
  /** The free trial that starts, with its first charge; `null`: there is none. */
  trial: { days: number; firstChargeAt: string; firstCharge: number } | null;
}
