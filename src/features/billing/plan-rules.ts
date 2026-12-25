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
  /** `rolloverMax`: the most unused credits kept for the next period; `overageMax`: the most used and paid later (0 = none). */
  credits: readonly { type: string; credits: number; rolloverMax?: number; overageMax?: number }[];
  /** Only in the lists of the platform. */
  activeSubscribers: number;
  trialSubscribers: number;
  /** The names the backend knows for what the plan includes, by code: the screen uses them when it has no words of its own. */
  names?: PlanNames;
  /** Only in the lists of the platform: the name and the description in other languages (`{}`: none), for the editor. */
  translations: Translations;
}

/** code -> name, in the language of the page (what the modules of the app declare: `GET /plan/options`). */
export interface PlanNames {
  features: Readonly<Record<string, string>>;
  limits: Readonly<Record<string, string>>;
  credits: Readonly<Record<string, string>>;
}

/** What a price looks like on the card: how often it renews, or that it is paid once. */
export type PriceShape = { kind: "free" } | SoldShape;
type SoldShape =
  | { kind: "every"; interval: Interval; count: number }
  | { kind: "prepaid"; interval: Interval; count: number; periods: number }
  | { kind: "once" };

/** What the period of a price is made of. */
export type PricePeriod = Pick<PriceView, "type" | "interval" | "intervalCount" | "periodCount">;

function soldShapeOf(price: PricePeriod): SoldShape {
  const { type, interval, intervalCount: count } = price;
  if (type === "lifetime" || interval === null) return { kind: "once" };
  if (type === "prepaid")
    return { kind: "prepaid", interval, count, periods: price.periodCount ?? 1 };
  return { kind: "every", interval, count };
}

export const shapeOf = (price: PricePeriod | null): PriceShape =>
  price === null ? { kind: "free" } : soldShapeOf(price);

/** A way of paying a plan (monthly, every 3 months, 3 months at once, for life): one option of the selector. */
export interface PayWay {
  key: string;
  shape: SoldShape;
}

/** Two prices with the same key are the same way of paying, in whatever plan they are. */
export function wayOf(price: PricePeriod): string {
  const shape = soldShapeOf(price);
  if (shape.kind === "once") return "once";
  const periods = shape.kind === "prepaid" ? shape.count * shape.periods : shape.count;
  return `${shape.kind}-${shape.interval}-${String(periods)}`;
}

const INTERVAL_DAYS: Record<Interval, number> = { day: 1, week: 7, month: 30, year: 365 };
const MONTHLY = wayOf({
  type: "recurring",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
});
const YEARLY = wayOf({ type: "recurring", interval: "year", intervalCount: 1, periodCount: null });

/** Monthly, yearly, what renews every other time, what is prepaid, for life; the shortest first inside each group. */
function inOrder(a: PricePeriod, b: PricePeriod): number {
  const rank = (price: PricePeriod): [number, number] => {
    const key = wayOf(price);
    const days =
      (price.interval === null ? 0 : INTERVAL_DAYS[price.interval]) *
      price.intervalCount *
      (price.periodCount ?? 1);
    if (key === MONTHLY) return [0, days];
    if (key === YEARLY) return [1, days];
    return [key === "once" ? 4 : price.type === "prepaid" ? 3 : 2, days];
  };
  const [group, days] = rank(a);
  const [otherGroup, otherDays] = rank(b);
  return group - otherGroup || days - otherDays;
}

/** The prices of a plan that are on sale, in the order of the selector. */
const onSale = (plan: Pick<PlanView, "prices">): PriceView[] =>
  plan.prices.filter((price) => price.status === "active").sort(inOrder);

/**
 * The options of the selector of the price page: every way of paying that these plans have, so no price is hidden. It
 * exists only when some plan can be paid in two ways or more (anywhere else it would switch nothing). Empty: no selector.
 */
export function waysOf(plans: readonly Pick<PlanView, "prices">[]): PayWay[] {
  const sold = plans.map((plan) => onSale(plan).filter((price) => price.amount > 0));
  if (!sold.some((prices) => new Set(prices.map(wayOf)).size > 1)) return [];
  const ways = new Map<string, PayWay>();
  for (const price of sold.flat().sort(inOrder)) {
    const key = wayOf(price);
    if (!ways.has(key)) ways.set(key, { key, shape: soldShapeOf(price) });
  }
  return [...ways.values()];
}

/**
 * The price a card shows for the chosen way of paying (a key of `waysOf`); a plan that does not have it shows its own,
 * the first one in the order of the selector; `null` when it has none (a free plan).
 */
export function priceFor(plan: Pick<PlanView, "prices">, way: string | null): PriceView | null {
  const prices = onSale(plan);
  return prices.find((price) => wayOf(price) === way) ?? prices[0] ?? null;
}

/**
 * The card that stands out ("Recommended": a new SaaS has no "most chosen" to tell). The backend has no such flag, so
 * the rule is the usual layout of a price page: with three plans the one in the middle; with two the one that is not the
 * plan everybody starts with; otherwise none. Returns the code of the plan, or `null`.
 */
export function featuredCode(plans: readonly PlanView[]): string | null {
  if (plans.length === 3) return plans[1]?.code ?? null;
  if (plans.length === 2) return plans.find((plan) => !plan.isDefault)?.code ?? null;
  return null;
}

/** The months one payment covers (12 for a year); `null` for days, weeks and a price paid once. */
export function monthsOf(price: PricePeriod): number | null {
  if (price.type === "lifetime" || (price.interval !== "month" && price.interval !== "year"))
    return null;
  const periods = price.type === "prepaid" ? (price.periodCount ?? 1) : 1;
  return price.intervalCount * periods * (price.interval === "year" ? 12 : 1);
}

/** The price every discount is counted from: the one that renews each month; `undefined` when the plan has none on sale. */
export const monthlyPrice = (plan: Pick<PlanView, "prices">): PriceView | undefined =>
  onSale(plan).find((price) => wayOf(price) === MONTHLY && price.amount > 0);

export interface Saving {
  /** Against paying the same months one by one, rounded down so it never promises more than it gives. */
  percent: number;
  /** What each month ends up costing, in minor units. */
  perMonth: number;
}

/** What a price of several months saves against the monthly one of the same plan; `null` when it saves nothing. */
export function savingOf(plan: Pick<PlanView, "prices">, price: PriceView | null): Saving | null {
  const month = monthlyPrice(plan);
  const months = price === null ? null : monthsOf(price);
  if (price === null || month === undefined || months === null || months < 2) return null;
  if (price.perSeat !== month.perSeat || price.currency !== month.currency) return null;
  // Whole numbers first: 1 - 5100 / 6000 is 0.15000000000000002, and 14.999... would be rounded to 14
  const percent = Math.floor(
    ((month.amount * months - price.amount) * 100) / (month.amount * months),
  );
  return percent < 1 ? null : { percent, perMonth: Math.round(price.amount / months) };
}

/** "Save up to N %" of paying several months at once, from the plans on sale; `null` when no plan saves anything. */
export function bestSaving(plans: readonly Pick<PlanView, "prices">[]): number | null {
  const percents = plans.flatMap((plan) =>
    onSale(plan).map((price) => savingOf(plan, price)?.percent ?? 0),
  );
  const best = Math.max(0, ...percents);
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

/** "exports_per_month" is the metric `exports` over a `month` once the period is cut off; used when no text is defined. */
export function humanize(key: string): string {
  const spaced = key.replaceAll(/[._]+/g, " ").trim();
  return spaced === "" ? key : spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Whether a limit belongs on the card of a plan. A limit of 0 is something the plan does not have, and the pause of the agents
 * is how the app behaves, not something anybody buys.
 */
export const isCardLimit = (limit: Pick<LimitView, "metric" | "limit">): boolean =>
  limit.limit > 0 && limit.metric !== "ai_credits_pause_at_percent";

/** The metric without the period it ends in (`exports_per_month` with `month`: `exports`). */
export function metricBase(metric: string, period: LimitPeriod): string {
  const suffix = `_per_${period}`;
  return metric.endsWith(suffix) ? metric.slice(0, -suffix.length) : metric;
}
