import type { ErrorView } from "@/lib/api-error";

/** Result of an action of the platform on a payment: done, or the codes of what failed. */
export interface AdminPaymentState {
  ok?: true;
  view?: ErrorView;
}

/**
 * Result of a refund (or of the resolution of one): what the backend left. `status` is the state of the refund (a
 * refund the provider did not confirm is `pending` or `unknown`: the screen says so and offers "Resolve").
 */
export interface RefundState {
  ok?: true;
  view?: ErrorView;
  status?: string;
}

/** Result of an action on a coupon: the coupon that was saved, or the codes of what failed. */
export interface CouponAdminState {
  ok?: true;
  view?: ErrorView;
  coupon?: { id: number; code: string };
}
