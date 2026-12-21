import { z } from "zod";
import { translationsWire } from "@/lib/i18n/translations";
import {
  INTERVALS,
  LIMIT_PERIODS,
  PRICE_TYPES,
  type PlanView,
  type PriceView,
} from "../plan-rules";

/**
 * The plans as the backend sends them: the public list (`GET /plans`, billing schemas `Plan` and `PlanPrice`) and the
 * ones of the platform (`PlanAdmin`, `PlanPriceAdmin`). One reader for both: the fields only the platform sees are
 * optional. Amounts are integers in minor units; `*_display` texts are never read.
 */

const priceWire = z.object({
  id: z.number().int(),
  type: z.enum(PRICE_TYPES),
  amount: z.number().int().min(0),
  /** Backend 2.1r: the amount is of one person and the customer says how many. */
  per_seat: z.boolean().optional(),
  currency: z.string(),
  interval: z.enum(INTERVALS).nullish(),
  interval_count: z.number().int().min(1),
  period_count: z.number().int().nullish(),
  trial_days: z.number().int().min(0),
  status: z.enum(["active", "archived"]),
});

/** The periods a limit can have in the backend: a limit that never resets is `lifetime`. */
export const limitPeriodWire = z.enum(LIMIT_PERIODS);

export const planWire = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  currency: z.string(),
  prices: z.array(priceWire),
  features: z.array(z.string()),
  // Backend 2.1, phase 5: the names of what the modules declare, in the language of the request
  feature_names: z.record(z.string(), z.string()).optional(),
  limits: z.array(
    z.object({
      metric: z.string(),
      limit: z.number(),
      period: limitPeriodWire,
      name: z.string().nullish(),
    }),
  ),
  // Backend 3.1.3: the most unused credits kept for the next period, and the most used and paid at the end of it
  credits: z.array(
    z.object({
      type: z.string(),
      credits: z.number(),
      name: z.string().nullish(),
      rollover_max: z.number().optional(),
      overage_max: z.number().optional(),
    }),
  ),
  is_default: z.boolean(),
  is_public: z.boolean().optional(),
  status: z.enum(["active", "archived"]).optional(),
  active_subscribers: z.number().int().optional(),
  trial_subscribers: z.number().int().optional(),
  translations: translationsWire.optional(),
});

export type PlanWire = z.infer<typeof planWire>;
export type PriceWire = z.infer<typeof priceWire>;

export function toPriceView(wire: PriceWire): PriceView {
  return {
    id: wire.id,
    type: wire.type,
    amount: wire.amount,
    perSeat: wire.per_seat === true,
    currency: wire.currency,
    interval: wire.interval ?? null,
    intervalCount: wire.interval_count,
    periodCount: wire.period_count ?? null,
    trialDays: wire.trial_days,
    status: wire.status,
  };
}

const namesOf = (
  pairs: readonly (readonly [string, string | null | undefined])[],
): Record<string, string> =>
  Object.fromEntries(
    pairs.flatMap(([code, name]) => (name === null || name === undefined ? [] : [[code, name]])),
  );

export function toPlanView(wire: PlanWire): PlanView {
  return {
    id: wire.id,
    code: wire.code,
    name: wire.name,
    description: wire.description ?? null,
    isDefault: wire.is_default,
    isPublic: wire.is_public ?? true,
    status: wire.status ?? "active",
    prices: wire.prices.map(toPriceView),
    features: wire.features,
    limits: wire.limits.map(({ metric, limit, period }) => ({ metric, limit, period })),
    credits: wire.credits.map((credit) => ({
      type: credit.type,
      credits: credit.credits,
      rolloverMax: credit.rollover_max ?? 0,
      overageMax: credit.overage_max ?? 0,
    })),
    activeSubscribers: wire.active_subscribers ?? 0,
    trialSubscribers: wire.trial_subscribers ?? 0,
    translations: wire.translations ?? {},
    names: {
      features: wire.feature_names ?? {},
      limits: namesOf(wire.limits.map((limit) => [limit.metric, limit.name])),
      credits: namesOf(wire.credits.map((credit) => [credit.type, credit.name])),
    },
  };
}

/** The currency of a plan: the one of its first price, USD when it has none (this phase sells in USD only). */
export const currencyOf = (plan: Pick<PlanView, "prices">): string =>
  plan.prices[0]?.currency ?? "USD";
