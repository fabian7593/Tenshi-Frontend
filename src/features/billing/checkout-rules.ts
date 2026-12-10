import { seatsFrom } from "@/lib/session/plan-intent";
import type { ChangeQuote } from "./change-rules";
import type { Interval, PlanView, PriceView } from "./plan-rules";
import { totalFor } from "./seat-rules";
import type { MySubscription } from "./subscription-rules";

/**
 * The rules of the one checkout screen (`/billing/checkout`). It serves six things: buying a plan, changing to a dearer
 * price (the quote charges), adding seats, paying the next period by hand, the free trial that asks for the card at the
 * start, and a pack of credits. Pure. The amounts are the BACKEND's (a price, a quote, the price now paid); the one sum
 * the web makes is the first purchase of a price per person, which has no quote (`totalFor`).
 */

export const CHECKOUT_KINDS = ["buy", "change", "seats", "renew", "trial", "pack"] as const;
export type CheckoutKind = (typeof CHECKOUT_KINDS)[number];

export interface CheckoutRequest {
  kind: CheckoutKind;
  planCode: string | null;
  priceId: number | null;
  /** The seats in TOTAL: the ones to buy with a price per person, or the ones to have (`seats`). */
  seats?: number | null;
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
  if (kind === "buy" || kind === "trial")
    return planCode === null || priceId === null ? null : { kind, planCode, priceId, ...seats };
  return null;
}

/** The address of the checkout for a request (the buttons of the screens that lead here use it). */
export function checkoutHref(request: CheckoutRequest): string {
  const params = new URLSearchParams({ kind: request.kind });
  if (request.planCode !== null) params.set("plan", request.planCode);
  if (request.priceId !== null) params.set("price", String(request.priceId));
  if (request.seats != null) params.set("seats", String(request.seats));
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
  /** The price of the plan, minor units; all the seats together when it is per person. */
  amount: number;
  /** Only a price per person: how many seats and what ONE costs (`null`: not known here). */
  seats?: { count: number; each: number | null } | null;
  /** What is charged today, minor units: the price, the quote of a change, or 0 for a trial. `null`: not known. */
  dueNow: number | null;
  /** The quote of a change (credit for the time not used, dates). */
  quote: ChangeQuote | null;
  /** A trial with the card: how many free days. */
  trialDays: number;
  /** Only the order of a pack: how many credits it adds (when the payment succeeds). */
  credits?: number;
  /** The first charge after the trial (ISO), when the screen can say it. */
  chargeOn: string | null;
  /** Only the order of the next period: what `next_charge` took off, and the downgrade that waits (if any). */
  renewal?: {
    discount: number;
    credit: number;
    downgrade: { planName: string; on: string } | null;
  } | null;
}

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
 * The order of buying a plan (or of its trial with the card): the plan, the price and what is due today. `count`: the seats
 * of a price per person. There is no quote of a first purchase, so this total is the price times the seats, as the price
 * page showed it; the backend charges its own sum (the same one) and never reads an amount from here.
 */
export function orderOfPrice(
  kind: "buy" | "trial",
  plan: PlanView,
  price: PriceView,
  now: Date,
  count = 1,
): OrderView {
  const trial = kind === "trial";
  const DAY = 86_400_000;
  const total = totalFor(price, count);
  return {
    kind,
    planName: plan.name,
    interval: price.interval,
    intervalCount: price.intervalCount,
    currency: price.currency,
    amount: total,
    seats: price.perSeat ? { count, each: price.amount } : null,
    dueNow: trial ? 0 : total,
    quote: null,
    trialDays: trial ? price.trialDays : 0,
    chargeOn: trial ? new Date(now.getTime() + price.trialDays * DAY).toISOString() : null,
  };
}

/** The order of a pack of credits: its name, its price and the credits it adds once the backend says the payment succeeded. */
export function orderOfPack(pack: {
  name: string;
  credits: number;
  price: number;
  currency: string;
}): OrderView {
  return {
    kind: "pack",
    planName: pack.name,
    interval: null,
    intervalCount: 1,
    currency: pack.currency,
    amount: pack.price,
    dueNow: pack.price,
    quote: null,
    trialDays: 0,
    chargeOn: null,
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
    trialDays: 0,
    chargeOn: null,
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
    trialDays: 0,
    chargeOn: null,
  };
}

/**
 * The order of the next period, which the customer pays by hand. The amount and the interval are the price the
 * SUBSCRIPTION is on (`subscription.price`), not the plan's first price: a yearly subscription renews a year. Without that
 * price the order has no amount (`dueNow: null`) and the screen says so in neutral words. `null` with nothing to renew.
 */
export function orderOfRenewal(mine: MySubscription): OrderView | null {
  const { plan, subscription } = mine;
  // A plan the platform gave has no next period to pay
  if (plan === null || subscription === null || subscription.complimentary) return null;
  const next = subscription.nextCharge;
  const price = subscription.price;
  const scheduled = subscription.scheduledChange;
  // What `/renew` will charge is `next_charge` (coupon and credit already taken off, the price of a waiting downgrade),
  // never `subscription.price`, which is the price the subscription is on today. Without it: the neutral text.
  return {
    kind: "renew",
    planName: next === null || scheduled === null ? plan.name : scheduled.planName,
    interval: next === null ? (price?.interval ?? null) : next.interval,
    intervalCount: next === null ? (price?.intervalCount ?? 1) : next.intervalCount,
    currency: next === null ? (price?.currency ?? plan.currency) : next.currency,
    amount: next === null ? 0 : next.amount,
    // What one seat costs is known only when the next period is on the price of today
    seats:
      next?.quantity == null
        ? null
        : {
            count: next.quantity,
            each: price?.perSeat === true && price.priceId === next.priceId ? price.amount : null,
          },
    dueNow: next === null ? null : next.total,
    quote: null,
    trialDays: 0,
    chargeOn: null,
    renewal:
      next === null
        ? null
        : {
            discount: next.discount,
            credit: next.credit,
            downgrade:
              scheduled === null ? null : { planName: scheduled.planName, on: scheduled.appliesAt },
          },
  };
}
