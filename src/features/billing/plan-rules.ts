import type { TrialPaymentMethod } from "@/lib/capabilities";
import type { Translations } from "@/lib/i18n/translations";

/**
 * The rules of the price page and of the plan screens (specs/100-phase-2-saas.md, section 4.3). Pure: the page and the
 * live preview of the editor draw what these functions say, so they cannot disagree.
 */

export const INTERVALS = ["day", "week", "month", "year"] as const;
export type Interval = (typeof INTERVALS)[number];
export const PRICE_TYPES = ["recurring", "prepaid", "lifetime"] as const;
export type PriceType = (typeof PRICE_TYPES)[number];
export const LIMIT_PERIODS = ["day", "week", "month", "lifetime"] as const;
export type LimitPeriod = (typeof LIMIT_PERIODS)[number];

export interface PriceView {
  id: number;
  type: PriceType;
  /** Minor units of the currency (700 is US$7.00); of ONE person when the price is per seat. */
  amount: number;
  /** The price is paid for each person: the customer says how many (`seat-rules.ts`). */
  perSeat: boolean;
  currency: string;
  /** `null` for a lifetime price. */
  interval: Interval | null;
  intervalCount: number;
  /** A prepaid price: how many periods one payment covers. */
  periodCount: number | null;
  trialDays: number;
  status: "active" | "archived";
}

export interface LimitView {
  metric: string;
  limit: number;
  period: LimitPeriod;
}

export interface PlanView {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  isPublic: boolean;
  status: "active" | "archived";
  prices: readonly PriceView[];
  features: readonly string[];
  limits: readonly LimitView[];
  credits: readonly { type: string; credits: number }[];
  /** Only in the lists of the platform. */
  activeSubscribers: number;
  trialSubscribers: number;
  /** Only in the lists of the platform: the name and the description in other languages (`{}`: none), for the editor. */
  translations: Translations;
}

/** The interval of the selector of the price page. */
export type PageInterval = "month" | "year";

/** A recurring price that renews every single month or year: the ones the selector can tell apart. */
const isSimple = (price: PriceView, interval: PageInterval): boolean =>
  price.type === "recurring" &&
  price.status === "active" &&
  price.interval === interval &&
  price.intervalCount === 1;

/**
 * The selector "monthly / yearly" exists only when some plan sells both a monthly and a yearly price (anywhere else it
 * would switch nothing). Empty: no selector.
 */
export function availableIntervals(plans: readonly PlanView[]): PageInterval[] {
  const has = (interval: PageInterval) =>
    plans.some((plan) => plan.prices.some((price) => isSimple(price, interval)));
  return has("month") && has("year") ? ["month", "year"] : [];
}

/**
 * The price a card shows for the chosen interval: the plan's price of that interval; else the one that does not renew
 * (a lifetime or prepaid price); else its first active price of any interval; `null` when it has none (a free plan).
 */
export function priceFor(plan: PlanView, wanted: PageInterval): PriceView | null {
  const active = plan.prices.filter((price) => price.status === "active");
  return (
    active.find((price) => isSimple(price, wanted)) ??
    active.find((price) => price.type !== "recurring") ??
    active[0] ??
    null
  );
}

/**
 * The card that stands out ("Most chosen"). The backend has no such flag, so the rule is the usual layout of a price
 * page: with three plans the one in the middle; with two the one that is not the plan everybody starts with; otherwise
 * none. Returns the code of the plan, or `null`.
 */
export function featuredCode(plans: readonly PlanView[]): string | null {
  if (plans.length === 3) return plans[1]?.code ?? null;
  if (plans.length === 2) return plans.find((plan) => !plan.isDefault)?.code ?? null;
  return null;
}

/** "Save up to N %" of paying a year at once, from the plans that sell both; `null` when no plan saves anything. */
export function yearlySavingPercent(plans: readonly PlanView[]): number | null {
  let best = 0;
  for (const plan of plans) {
    const month = plan.prices.find((price) => isSimple(price, "month"));
    const year = plan.prices.find((price) => isSimple(price, "year"));
    if (month === undefined || year === undefined || month.amount <= 0) continue;
    best = Math.max(best, Math.floor((1 - year.amount / (month.amount * 12)) * 100));
  }
  return best > 0 ? best : null;
}

export type TrialNote =
  | { kind: "none" }
  /** The trial starts with no card (`billing.trial_payment_method = "end"`). */
  | { kind: "noCard"; days: number }
  /** The card is asked now and nothing is charged until `chargeOn` (`"start"`). */
  | { kind: "card"; days: number; chargeOn: Date };

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the card of a price says about its free trial, for the mode of the whole SaaS. */
export function trialNote(price: PriceView | null, mode: TrialPaymentMethod, now: Date): TrialNote {
  if (price === null || price.trialDays <= 0) return { kind: "none" };
  if (mode === "start")
    return {
      kind: "card",
      days: price.trialDays,
      chargeOn: new Date(now.getTime() + price.trialDays * DAY_MS),
    };
  return { kind: "noCard", days: price.trialDays };
}

/** What a price looks like on the card: how often it renews, or that it is paid once. */
export type PriceShape =
  | { kind: "free" }
  | { kind: "every"; interval: Interval; count: number }
  | { kind: "prepaid"; interval: Interval; count: number; periods: number }
  | { kind: "once" };

/** What the period of a price is made of. */
export type PricePeriod = Pick<PriceView, "type" | "interval" | "intervalCount" | "periodCount">;

export function shapeOf(price: PricePeriod | null): PriceShape {
  if (price === null) return { kind: "free" };
  if (price.type === "lifetime" || price.interval === null) return { kind: "once" };
  if (price.type === "prepaid")
    return {
      kind: "prepaid",
      interval: price.interval,
      count: price.intervalCount,
      periods: price.periodCount ?? 1,
    };
  return { kind: "every", interval: price.interval, count: price.intervalCount };
}

/** "exports_per_month" is the metric `exports` over a `month` once the period is cut off; used when no text is defined. */
export function humanize(key: string): string {
  const spaced = key.replaceAll(/[._]+/g, " ").trim();
  return spaced === "" ? key : spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** The metric without the period it ends in (`exports_per_month` with `month`: `exports`). */
export function metricBase(metric: string, period: LimitPeriod): string {
  const suffix = `_per_${period}`;
  return metric.endsWith(suffix) ? metric.slice(0, -suffix.length) : metric;
}
