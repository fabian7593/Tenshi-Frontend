import { seatsFrom } from "@/lib/session/plan-intent";
import type { ChangeQuote } from "./change-rules";
import { cleanCouponCode } from "./coupon-rules";
import type { Interval, PlanView, PriceView } from "./plan-rules";
import type { PurchaseQuote } from "./purchase-quote";
import { mayPayNow, paidUntilOf, type MySubscription } from "./subscription-rules";

/**
 * The rules of the one checkout screen (`/billing/checkout`). It serves six things: buying a plan, changing to a dearer
 * price (the quote charges), adding seats, paying the next period by hand, the free trial that asks for the card at the
 * start, and a pack of credits. Pure. Every amount is the BACKEND's (a quote or the next charge): the web writes them and
 * never works one out.
 */

export const CHECKOUT_KINDS = ["buy", "change", "seats", "renew", "trial", "pack"] as const;
export type CheckoutKind = (typeof CHECKOUT_KINDS)[number];

export interface CheckoutRequest {
  kind: CheckoutKind;
  planCode: string | null;
  priceId: number | null;
  /** The seats in TOTAL: the ones to buy with a price per person, or the ones to have (`seats`). */
  seats?: number | null;
  /** A coupon typed at the checkout of a purchase: it is in the address, so the quote of the page already has it. */
  coupon?: string | null;
  /** The person came from the page that invites people and goes back to it. */
  from?: "invitations" | null;
}

type Query = Readonly<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const ID = /^[1-9]\d{0,9}$/;

/**
 * What the address asks for (`?kind=buy&plan=pro&price=12`, and `&seats=5` for a price per person), or `null` when it is
 * not a request the screen understands. Buying and the trial need the plan and the price; a change needs the new price; more
 * seats need how many in total; a renewal needs nothing (the backend pays the current plan and price).
 */
export function parseCheckoutRequest(query: Query): CheckoutRequest | null {
  const kind = first(query.kind);
  const plan = first(query.plan);
  const price = first(query.price);
  const priceId = price !== undefined && ID.test(price) ? Number(price) : null;
  const planCode = plan !== undefined && PLAN_CODE.test(plan) ? plan : null;
  const count = seatsFrom(first(query.seats));
  const seats = count === null ? {} : { seats: count };
  if (kind === "renew") return { kind, planCode: null, priceId: null };
  if (kind === "seats")
    return count === null
      ? null
      : {
          kind,
          planCode: null,
          priceId: null,
          seats: count,
          ...(first(query.from) === "invitations" ? { from: "invitations" } : {}),
        };
  // A pack of credits (phase 2d): `price` carries the id of the PACK (the same checkout, no plan)
  if (kind === "pack") return priceId === null ? null : { kind, planCode: null, priceId };
  if (kind === "change")
    return priceId === null ? null : { kind, planCode: null, priceId, ...seats };
  if (kind === "buy" || kind === "trial") {
    const coupon = cleanCouponCode(first(query.coupon) ?? "");
    return planCode === null || priceId === null
      ? null
      : { kind, planCode, priceId, ...seats, ...(coupon === null ? {} : { coupon }) };
  }
  return null;
}

/** The address of the checkout for a request (the buttons of the screens that lead here use it). */
export function checkoutHref(request: CheckoutRequest): string {
  const params = new URLSearchParams({ kind: request.kind });
  if (request.planCode !== null) params.set("plan", request.planCode);
  if (request.priceId !== null) params.set("price", String(request.priceId));
  if (request.seats != null) params.set("seats", String(request.seats));
  if (request.coupon != null) params.set("coupon", request.coupon);
  if (request.from != null) params.set("from", request.from);
  return `/billing/checkout?${params.toString()}`;
}

/** What the order summary says; every amount comes from the backend. */
export interface OrderView {
  kind: CheckoutKind;
  planName: string;
  interval: Interval | null;
  intervalCount: number;
  currency: string;
  /** The price before anything is taken off, minor units; all the seats together when it is per person. */
  amount: number;
  /** Only a price per person: how many seats and what ONE costs (`null`: not known here). */
  seats?: { count: number; each: number | null } | null;
  /**
   * What is charged today, minor units; 0 with a free trial or a balance that covers it. `null`: there is nothing to pay
   * here (it was bought a moment ago, or the next period is charged by itself), so there is no button.
   */
  dueNow: number | null;
  /** What comes off the price: a coupon (`coupon`: its code, when the backend says it) and the balance of the owner. */
  taken?: { discount: number; coupon: string | null; credit: number } | null;
  /**
   * The plan this purchase takes the place of, which ends today: `paid` (what was not used is left as balance), `forLife`
   * (nothing is given back) or `unpaid` (a trial, or a payment that is late: nothing is left over).
   */
  takesPlace?: "paid" | "forLife" | "unpaid" | null;
  /** One payment and no more (a pack, a plan that is prepaid or for life): no way of paying charges it again. */
  paidOnce?: boolean;
  /** The time a purchase pays (`end: null`: for life). */
  period?: { start: string; end: string | null } | null;
  /** Only a free trial: its days, and the first charge, after it. */
  trial?: { days: number; chargeOn: string; charge: number } | null;
  /** The quote of a change (credit for the time not used, dates). */
  quote: ChangeQuote | null;
  /** Only the order of a pack: how many credits it adds (when the payment succeeds). */
  credits?: number;
  /** Only the order of the next period: the downgrade that waits. */
  downgrade?: { planName: string; on: string } | null;
}

/** There is nothing to charge today, so no way of paying is asked (a trial may still ask for the card: `trialMode`). */
export const isFree = (order: OrderView, trialMode: "start" | "end"): boolean =>
  order.dueNow === 0 && (order.trial == null || trialMode === "end");

/** The plan and price a request points at, from the public list. */
export function findPrice(
  plans: readonly PlanView[],
  request: CheckoutRequest,
): { plan: PlanView; price: PriceView } | null {
  for (const plan of plans) {
    if (request.planCode !== null && plan.code !== request.planCode) continue;
    const price = plan.prices.find(
      (item) => item.id === request.priceId && item.status === "active",
    );
    if (price !== undefined) return { plan, price };
  }
  return null;
}

/**
 * The order of buying a plan, as the backend quoted it. With a free trial that is still there the order IS the trial,
 * whatever the address says: the backend starts it, and today nothing is charged.
 */
export function orderOfPurchase(plan: PlanView, price: PriceView, quote: PurchaseQuote): OrderView {
  const { trial } = quote;
  return {
    kind: trial === null ? "buy" : "trial",
    planName: plan.name,
    interval: price.interval,
    intervalCount: price.intervalCount,
    currency: quote.currency,
    amount: quote.subtotal,
    seats: quote.seats === null ? null : { count: quote.seats, each: quote.unitAmount },
    dueNow: quote.total,
    taken: { discount: quote.discount, coupon: quote.couponCode, credit: quote.credit },
    paidOnce: price.type !== "recurring",
    period: trial === null ? { start: quote.periodStart, end: quote.periodEnd } : null,
    trial:
      trial === null
        ? null
        : { days: trial.days, chargeOn: trial.firstChargeAt, charge: trial.firstCharge },
    quote: null,
  };
}

/** What was bought a moment ago (the page is drawn again after the payment): what they have, with nothing to charge. */
export function orderOfOwned(mine: MySubscription): OrderView | null {
  const { plan, subscription } = mine;
  if (plan === null || subscription === null) return null;
  const price = subscription.price;
  return {
    kind: subscription.status === "trialing" ? "trial" : "buy",
    planName: plan.name,
    interval: price?.interval ?? null,
    intervalCount: price?.intervalCount ?? 1,
    currency: price?.currency ?? plan.currency,
    amount: price?.total ?? 0,
    seats:
      price?.perSeat === true && subscription.quantity !== null
        ? { count: subscription.quantity, each: price.amount }
        : null,
    dueNow: null,
    paidOnce: price?.recurring === false,
    period: { start: subscription.currentPeriodStart, end: paidUntilOf(subscription) },
    quote: null,
  };
}

/** A pack of credits and what its purchase would charge now. The balance of the owner is for its plan: it never pays a pack. */
export interface PackQuote {
  name: string;
  credits: number;
  currency: string;
  price: number;
  /** What the coupon already redeemed takes off, and its code. */
  discount: number;
  couponCode: string | null;
  total: number;
}

/** The order of a pack of credits, which adds them once the backend says the payment succeeded. */
export function orderOfPack(pack: PackQuote): OrderView {
  return {
    kind: "pack",
    planName: pack.name,
    interval: null,
    intervalCount: 1,
    currency: pack.currency,
    amount: pack.price,
    dueNow: pack.total,
    paidOnce: true,
    taken: { discount: pack.discount, coupon: pack.couponCode, credit: 0 },
    quote: null,
    credits: pack.credits,
  };
}

/** The order of a change: the quote says what is charged now, the credit and the new dates. */
export function orderOfChange(
  plans: readonly PlanView[],
  quote: ChangeQuote,
  price: PriceView | null,
): OrderView | null {
  const plan = plans.find((item) => item.code === quote.toPlanCode);
  if (plan === undefined) return null;
  return {
    kind: "change",
    planName: plan.name,
    interval: price?.interval ?? null,
    intervalCount: price?.intervalCount ?? 1,
    currency: quote.currency,
    amount: quote.newAmount,
    seats:
      price?.perSeat === true && quote.toQuantity !== null
        ? { count: quote.toQuantity, each: price.amount }
        : null,
    dueNow: quote.chargeNow,
    quote,
  };
}

/** The order of more seats on the plan the company has: the quote says what is charged today and until when it pays. */
export function orderOfSeats(mine: MySubscription, quote: ChangeQuote): OrderView | null {
  const { plan, subscription } = mine;
  const price = subscription?.price ?? null;
  if (plan === null || price === null || !price.perSeat || quote.toQuantity === null) return null;
  return {
    kind: "seats",
    planName: plan.name,
    interval: price.interval,
    intervalCount: price.intervalCount,
    currency: quote.currency,
    amount: quote.newAmount,
    seats: { count: quote.toQuantity, each: price.amount },
    dueNow: quote.chargeNow,
    quote,
  };
}

/**
 * The order of the next period: what the backend says it costs (`next_charge`), with the coupon and the balance already
 * taken off, and never the first price of the plan (a yearly subscription renews a year). With `dueNow: null` it is
 * charged by itself and the screen says so. `null` with no next period (a gift, a plan that ends).
 */
export function orderOfRenewal(mine: MySubscription): OrderView | null {
  const { plan, subscription } = mine;
  // A plan the platform gave has no next period to pay
  if (plan === null || subscription === null || subscription.complimentary) return null;
  const next = subscription.nextCharge;
  if (next === null) return null;
  const price = subscription.price;
  const scheduled = subscription.scheduledChange;
  // What `/renew` will charge is `next_charge` (coupon and credit already taken off, the price of a waiting downgrade),
  // never `subscription.price`, which is the price the subscription is on today
  return {
    kind: "renew",
    planName: scheduled === null ? plan.name : scheduled.planName,
    interval: next.interval,
    intervalCount: next.intervalCount,
    currency: next.currency,
    amount: next.amount,
    // What one seat costs is known only when the next period is on the price of today
    seats:
      next.quantity === null
        ? null
        : {
            count: next.quantity,
            each: price?.perSeat === true && price.priceId === next.priceId ? price.amount : null,
          },
    // Charged by itself (the provider, or the card that is kept): there is nothing for the person to pay
    dueNow: mayPayNow(subscription) ? next.total : null,
    quote: null,
    taken: { discount: next.discount, coupon: null, credit: next.credit },
    downgrade:
      scheduled === null ? null : { planName: scheduled.planName, on: scheduled.appliesAt },
  };
}
