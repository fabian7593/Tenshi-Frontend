import type { ChangeQuote } from "./change-rules";
import type { Interval, PlanView, PriceView } from "./plan-rules";
import type { MySubscription } from "./subscription-rules";

/**
 * The rules of the one checkout screen (`/billing/checkout`). It serves four things: buying a plan, changing to a dearer
 * price (the quote charges), paying the next period by hand, and the free trial that asks for the card at the start.
 * Pure. The amounts are the BACKEND's (a price, a quote, the price now paid): the web never works money out.
 */

export const CHECKOUT_KINDS = ["buy", "change", "renew", "trial", "pack"] as const;
export type CheckoutKind = (typeof CHECKOUT_KINDS)[number];

export interface CheckoutRequest {
  kind: CheckoutKind;
  planCode: string | null;
  priceId: number | null;
}

type Query = Readonly<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const ID = /^[1-9]\d{0,9}$/;

/**
 * What the address asks for (`?kind=buy&plan=pro&price=12`), or `null` when it is not a request the screen understands.
 * Buying and the trial need the plan and the price; a change needs the new price; a renewal needs nothing (the backend pays
 * the current plan and price).
 */
export function parseCheckoutRequest(query: Query): CheckoutRequest | null {
  const kind = first(query.kind);
  const plan = first(query.plan);
  const price = first(query.price);
  const priceId = price !== undefined && ID.test(price) ? Number(price) : null;
  const planCode = plan !== undefined && PLAN_CODE.test(plan) ? plan : null;
  if (kind === "renew") return { kind, planCode: null, priceId: null };
  // A pack of credits (phase 2d): `price` carries the id of the PACK (the same checkout, no plan)
  if (kind === "change" || kind === "pack")
    return priceId === null ? null : { kind, planCode: null, priceId };
  if (kind === "buy" || kind === "trial")
    return planCode === null || priceId === null ? null : { kind, planCode, priceId };
  return null;
}

/** The address of the checkout for a request (the buttons of the screens that lead here use it). */
export function checkoutHref(request: CheckoutRequest): string {
  const params = new URLSearchParams({ kind: request.kind });
  if (request.planCode !== null) params.set("plan", request.planCode);
  if (request.priceId !== null) params.set("price", String(request.priceId));
  return `/billing/checkout?${params.toString()}`;
}

/** What the order summary says; every amount comes from the backend. */
export interface OrderView {
  kind: CheckoutKind;
  planName: string;
  interval: Interval | null;
  intervalCount: number;
  currency: string;
  /** The price of the plan, minor units. */
  amount: number;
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

/** The order of buying a plan (or of its trial with the card): the plan, the price and what is due today. */
export function orderOfPrice(
  kind: "buy" | "trial",
  plan: PlanView,
  price: PriceView,
  now: Date,
): OrderView {
  const trial = kind === "trial";
  const DAY = 86_400_000;
  return {
    kind,
    planName: plan.name,
    interval: price.interval,
    intervalCount: price.intervalCount,
    currency: price.currency,
    amount: price.amount,
    dueNow: trial ? 0 : price.amount,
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
