import { z } from "zod";
import { INTERVALS, type Interval } from "../plan-rules";
import { limitPeriodWire } from "./wire";
import type { ChangeQuote } from "../change-rules";
import { overWire, toOver } from "../plan-fit-rules";
import type { SeatUse } from "../seat-rules";
import {
  CHARGED_BY,
  SUBSCRIPTION_STATUSES,
  type CurrentPlanView,
  type MySubscription,
  type ScheduledChangeView,
  type SubscriptionView,
} from "../subscription-rules";
import type { UsageMetric } from "../usage-rules";
import { walletBrand } from "../payment-method-rules";

/**
 * The subscription as the backend sends it (billing schemas `Subscription`, `SubscriptionDetail`, `Usage` and
 * `ChangeQuote`). Amounts are integers in minor units; the `*_display` texts are never read. Dates stay ISO texts.
 */

const date = z.string().nullish();
const interval = z.enum(INTERVALS).or(z.literal("")).nullish();

/** The seats bought (backend 2.1r); `null` or absent when the price is not per person. */
const quantity = z.number().int().nullish();

const priceWire = z.object({
  price_id: z.number().int(),
  /** What one seat costs when `per_seat`; `total` is what all of them cost. */
  amount: z.number().int(),
  per_seat: z.boolean().optional(),
  total: z.number().int().nullish(),
  currency: z.string(),
  type: z.string().optional(),
  interval,
  interval_count: z.number().int(),
});

const scheduledWire = z.object({
  price_id: z.number().int(),
  plan_code: z.string(),
  plan_name: z.string(),
  amount: z.number().int(),
  quantity,
  currency: z.string(),
  interval,
  applies_at: z.string(),
});

const nextChargeWire = z.object({
  charged_by: z.enum(CHARGED_BY),
  price_id: z.number().int(),
  plan_code: z.string(),
  amount: z.number().int(),
  discount: z.number().int(),
  credit: z.number().int(),
  total: z.number().int(),
  quantity,
  currency: z.string(),
  interval,
  interval_count: z.number().int(),
});

/** One subscription: the fields of the list and of every action; the detail adds the next two. */
export const subscriptionWire = z.object({
  id: z.number().int(),
  user_id: z.string().nullish(),
  plan_code: z.string(),
  quantity,
  status: z.enum(SUBSCRIPTION_STATUSES),
  current_period_start: z.string(),
  current_period_end: z.string(),
  cancel_at_period_end: z.boolean(),
  trial_ends_at: date,
  past_due_since: date,
  next_retry_at: date,
  grace_ends_at: date,
  has_saved_payment_method: z.boolean(),
  renews_automatically: z.boolean(),
  renewal_notice_at: date,
  /** 2.1p.2: the platform gave this plan; nothing is ever charged. */
  complimentary: z.boolean().default(false),
  /** 2.1p.2: when the plan ends by itself (`null`: it renews, or the gift has no end). */
  ends_at: date,
  scheduled_change: scheduledWire.nullish(),
  // A wallet (PayPal) has no card number: `last4` is null (backend 2.1n)
  payment_method: z
    .object({
      brand: z.string(),
      last4: z.string().nullish(),
      /** 2.1x: the principal saved method came from Apple Pay or Google Pay. */
      wallet: z.string().nullish(),
      /** 2.1x: the principal saved method has expired. */
      expired: z.boolean().nullish(),
    })
    .nullish(),
  /** Only `GET /me/subscription` carries it. */
  price: priceWire.nullish(),
  /** Only `GET /me/subscription` carries it: what the next period charges and who charges it. */
  next_charge: nextChargeWire.nullish(),
});
export type SubscriptionWire = z.infer<typeof subscriptionWire>;

const asInterval = (value: string | null | undefined): Interval | null =>
  value === undefined || value === null || value === "" ? null : (value as Interval);

function toScheduled(wire: z.infer<typeof scheduledWire>): ScheduledChangeView {
  return {
    priceId: wire.price_id,
    planCode: wire.plan_code,
    planName: wire.plan_name,
    amount: wire.amount,
    quantity: wire.quantity ?? null,
    currency: wire.currency,
    interval: asInterval(wire.interval),
    appliesAt: wire.applies_at,
  };
}

export function toSubscriptionView(wire: SubscriptionWire): SubscriptionView {
  return {
    id: wire.id,
    status: wire.status,
    planCode: wire.plan_code,
    quantity: wire.quantity ?? null,
    currentPeriodStart: wire.current_period_start,
    currentPeriodEnd: wire.current_period_end,
    cancelAtPeriodEnd: wire.cancel_at_period_end,
    trialEndsAt: wire.trial_ends_at ?? null,
    pastDueSince: wire.past_due_since ?? null,
    nextRetryAt: wire.next_retry_at ?? null,
    graceEndsAt: wire.grace_ends_at ?? null,
    hasSavedPaymentMethod: wire.has_saved_payment_method,
    renewsAutomatically: wire.renews_automatically,
    renewalNoticeAt: wire.renewal_notice_at ?? null,
    complimentary: wire.complimentary,
    endsAt: wire.ends_at ?? null,
    scheduledChange: wire.scheduled_change == null ? null : toScheduled(wire.scheduled_change),
    paymentMethod:
      wire.payment_method == null
        ? null
        : {
            brand: walletBrand(wire.payment_method.wallet ?? wire.payment_method.brand),
            last4: wire.payment_method.last4 ?? null,
            expired: wire.payment_method.expired === true,
          },
    nextCharge:
      wire.next_charge == null
        ? null
        : {
            chargedBy: wire.next_charge.charged_by,
            priceId: wire.next_charge.price_id,
            planCode: wire.next_charge.plan_code,
            amount: wire.next_charge.amount,
            discount: wire.next_charge.discount,
            credit: wire.next_charge.credit,
            total: wire.next_charge.total,
            quantity: wire.next_charge.quantity ?? null,
            currency: wire.next_charge.currency,
            interval: asInterval(wire.next_charge.interval),
            intervalCount: wire.next_charge.interval_count,
          },
    price:
      wire.price == null
        ? null
        : {
            priceId: wire.price.price_id,
            amount: wire.price.amount,
            perSeat: wire.price.per_seat === true,
            recurring: (wire.price.type ?? "recurring") === "recurring",
            total: wire.price.total ?? wire.price.amount,
            currency: wire.price.currency,
            interval: asInterval(wire.price.interval),
            intervalCount: wire.price.interval_count,
          },
  };
}

/** `seats` of `GET /me/subscription` and `GET /me/usage`; `null` in single mode or with `TENANCY.SEATS` off. */
export const seatUseWire = z.object({
  per_seat: z.boolean(),
  quantity: z.number().int().nullable(),
  limit: z.number().int().nullable(),
  used: z.number().int(),
});

export const toSeatUse = (wire: z.infer<typeof seatUseWire> | null | undefined): SeatUse | null =>
  wire == null
    ? null
    : {
        perSeat: wire.per_seat,
        quantity: wire.quantity,
        limit: wire.limit,
        used: wire.used,
      };

/** `data` of `GET /me/subscription`. */
export const mySubscriptionWire = z.object({
  plan: z
    .object({
      code: z.string(),
      name: z.string(),
      price: z.number().int(),
      currency: z.string(),
      interval,
      is_default: z.boolean(),
    })
    .nullable(),
  subscription: subscriptionWire.nullable(),
  trial_available: z.boolean(),
  /** The subscription of the agency pays for this space (billing `parent`): there is nothing to buy or pay here. */
  covered_by_agency: z.boolean().optional(),
  /** With `covered_by_agency`: the name of the agency that pays. */
  agency_name: z.string().nullish(),
  seats: seatUseWire.nullish(),
  owner_credit: z.array(z.object({ currency: z.string(), amount: z.number().int() })),
});

export function toMySubscription(wire: z.infer<typeof mySubscriptionWire>): MySubscription {
  const plan: CurrentPlanView | null =
    wire.plan === null
      ? null
      : {
          code: wire.plan.code,
          name: wire.plan.name,
          amount: wire.plan.price,
          currency: wire.plan.currency,
          interval: asInterval(wire.plan.interval),
          isDefault: wire.plan.is_default,
        };
  return {
    plan,
    subscription: wire.subscription === null ? null : toSubscriptionView(wire.subscription),
    trialAvailable: wire.trial_available,
    covered: wire.covered_by_agency === true,
    coveredBy: wire.covered_by_agency === true ? (wire.agency_name ?? null) : null,
    ownerCredit: wire.owner_credit
      .filter((item) => item.amount > 0)
      .map((item) => ({ currency: item.currency, amount: item.amount })),
    seats: toSeatUse(wire.seats),
  };
}

/** `data` of `GET /me/usage`. */
export const usageWire = z.object({
  plan: z.string(),
  metrics: z.array(
    z.object({
      metric: z.string(),
      name: z.string().nullish(),
      period: limitPeriodWire,
      limit: z.number().nullable(),
      used: z.number(),
      remaining: z.number().nullable(),
      resets_at: date,
    }),
  ),
});

export function toUsage(wire: z.infer<typeof usageWire>): UsageMetric[] {
  return wire.metrics.map((item) => ({
    metric: item.metric,
    ...(item.name === null || item.name === undefined ? {} : { name: item.name }),
    period: item.period,
    limit: item.limit,
    used: item.used,
    remaining: item.remaining,
    resetsAt: item.resets_at ?? null,
  }));
}

/** `data` of `GET /me/subscription/change/quote`. */
export const quoteWire = z.object({
  kind: z.enum(["upgrade", "downgrade"]),
  applies: z.enum(["now", "period_end"]),
  in_trial: z.boolean(),
  from_price_id: z.number().int(),
  to_price_id: z.number().int(),
  to_plan_code: z.string(),
  currency: z.string(),
  current_amount: z.number().int(),
  new_amount: z.number().int(),
  credit: z.number().int(),
  charge_now: z.number().int(),
  leftover_credit: z.number().int(),
  /** Backend 2.1r: only for a price per person. */
  from_quantity: quantity,
  to_quantity: quantity,
  added_seats_until: date,
  effective_at: z.string(),
  new_period_start: z.string(),
  new_period_end: z.string(),
  /** Backend 2.1p: what the target plan would not fit (empty when it fits). */
  over: z.array(overWire).nullish(),
});

/** `data` of `GET /me/subscription/fit`. */
export const fitWire = z.object({
  plan_code: z.string(),
  fits: z.boolean(),
  over: z.array(overWire),
});

export function toQuote(wire: z.infer<typeof quoteWire>): ChangeQuote {
  return {
    kind: wire.kind,
    applies: wire.applies,
    inTrial: wire.in_trial,
    fromPriceId: wire.from_price_id,
    toPriceId: wire.to_price_id,
    toPlanCode: wire.to_plan_code,
    currency: wire.currency,
    currentAmount: wire.current_amount,
    newAmount: wire.new_amount,
    credit: wire.credit,
    chargeNow: wire.charge_now,
    leftoverCredit: wire.leftover_credit,
    fromQuantity: wire.from_quantity ?? null,
    toQuantity: wire.to_quantity ?? null,
    addedSeatsUntil: wire.added_seats_until ?? null,
    effectiveAt: wire.effective_at,
    newPeriodStart: wire.new_period_start,
    newPeriodEnd: wire.new_period_end,
    over: (wire.over ?? []).map(toOver),
  };
}
