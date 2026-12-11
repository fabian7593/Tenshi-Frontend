import "server-only";
import { errorViewOf } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import {
  findPrice,
  orderOfOwned,
  orderOfPurchase,
  type CheckoutRequest,
  type OrderView,
} from "./checkout-rules";
import { couponProblemOf, type AppliedCoupon, type CouponProblem } from "./coupon-rules";
import { quoteCoupon } from "./dal/coupons";
import { getPurchaseQuote } from "./dal/purchase-quote";
import type { PlanView } from "./plan-rules";
import { startingSeats } from "./seat-rules";
import {
  giftOf,
  isBoughtAnew,
  isForLife,
  startedJustNow,
  stateOf,
  type MySubscription,
  type SubscriptionView,
} from "./subscription-rules";

const PLANS = "/billing/plans";

/** What the checkout of a purchase draws, where the person goes when there is nothing to buy, or that it cannot load. */
export type Purchase =
  | { order: OrderView; coupon: AppliedCoupon | null; couponProblem: CouponProblem | null }
  | { goTo: string }
  | { failed: true };

/** What is left of the plan that a purchase takes the place of. */
function leftBy(replaced: SubscriptionView): NonNullable<OrderView["takesPlace"]> {
  if (replaced.status !== "active") return "unpaid";
  return isForLife(replaced.price) ? "forLife" : "paid";
}

/**
 * The order of buying a plan, quoted by the backend for these seats and this coupon. Who has a live subscription changes plan
 * (the plans page knows how), unless one of the two prices does not renew: that one is bought, and takes the place of the
 * plan there was. A gift of the platform is not bought, so any plan takes its place.
 */
export async function loadPurchase(
  session: SessionData,
  request: CheckoutRequest,
  plans: readonly PlanView[],
  mine: MySubscription,
): Promise<Purchase> {
  const current = mine.subscription;
  const state = stateOf(current);
  const live = current !== null && state !== "canceled" && state !== "expired";
  const replaced = live && giftOf(current) === null ? current : null;
  const found = findPrice(plans, request);
  if (replaced !== null) {
    // The page is drawn again after the payment that started it: the person must still read that it worked
    const bought = replaced.price === null || replaced.price.priceId === request.priceId;
    const order = bought && startedJustNow(replaced) ? orderOfOwned(mine) : null;
    if (order !== null) return { order, coupon: null, couponProblem: null };
    if (found === null || !isBoughtAnew(replaced.price, found.price)) return { goTo: PLANS };
  }
  if (found === null) return { goTo: PLANS };
  // A price per person is bought for the number chosen, and never for fewer than the people there are now
  const seats = found.price.perSeat ? startingSeats(request.seats, mine.seats) : null;
  const code = request.coupon ?? null;
  const asked = { planCode: found.plan.code, priceId: found.price.id, seats, couponCode: code };
  const quote = await getPurchaseQuote(session, asked);
  if (!quote.ok) {
    if (quote.error.kind !== "http" || quote.error.status >= 500) return { failed: true };
    // Refused without a coupon: the plan is chosen again (the plans page says why). With one, it is asked without it
    if (code === null) return { goTo: PLANS };
    const without = await loadPurchase(session, { ...request, coupon: null }, plans, mine);
    return "order" in without
      ? { ...without, couponProblem: couponProblemOf(errorViewOf(quote.error)) }
      : without;
  }
  // The trial was asked for and there is none any more: it is never turned into a payment
  if (request.kind === "trial" && quote.value.trial === null) return { goTo: PLANS };
  // A trial takes no coupon here (nothing is charged today): its first charge is written without it
  if (code !== null && quote.value.trial !== null)
    return loadPurchase(session, { ...request, coupon: null }, plans, mine);
  const order: OrderView = {
    ...orderOfPurchase(found.plan, found.price, quote.value),
    takesPlace: replaced === null || quote.value.renewsCurrent ? null : leftBy(replaced),
  };
  if (code === null) return { order, coupon: null, couponProblem: null };
  // Good, but not for this price
  if (quote.value.couponCode !== code)
    return { order, coupon: null, couponProblem: "not_applicable" };
  // For how many charges it lasts is said by the quote of the coupon itself
  const says = await quoteCoupon(session, { code, priceId: asked.priceId, seats });
  const coupon = { code, quote: says.ok ? says.value : null };
  return { order, coupon, couponProblem: null };
}
