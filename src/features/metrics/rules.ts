/**
 * The rules of the business panel (`GET /subscriptions/metrics`, specs/100-phase-2-saas.md, section 4.8). Pure. Every number
 * is the backend's: this file only reads the range of the address, writes amounts by currency (never added together) and makes
 * the CSV. The definitions of each metric are in the messages (they repeat the ones of the billing guide of the backend).
 */

/** Amounts by currency, in minor units: `{ USD: 12000, CRC: 450000 }`. Different currencies are never added. */
export type MoneyByCurrency = Readonly<Record<string, number>>;

export interface PlanMetrics {
  planCode: string;
  planName: string | null;
  subscribers: number;
  /** 0 when nobody pays this plan per person. */
  paidSeats: number;
  mrr: MoneyByCurrency;
}

export interface MonthMetrics {
  /** `2026-12`. */
  month: string;
  new: number;
  churned: number;
  revenue: MoneyByCurrency;
}

export interface MetricsView {
  generatedAt: string;
  tenancy: "single" | "multi";
  countedBy: "organization" | "user";
  range: { from: string; to: string };
  mrrPastDue: "include" | "exclude";
  mrr: MoneyByCurrency;
  arr: MoneyByCurrency;
  counts: {
    active: number;
    trialing: number;
    pastDue: number;
    cancelScheduled: number;
    paused: number;
  };
  /** Plans the platform gave and that run now: they pay nothing, so they are in no other number. */
  complimentaryActive: number;
  /** The seats paid now on the plans charged per person; 0 when there is none, and then the panel does not show it. */
  paidSeats: number;
  plans: readonly PlanMetrics[];
  newSubscriptions: number;
  trialsStarted: number;
  trialsConverted: number;
  /** 0 to 1; `null` when no trial started. */
  conversionRate: number | null;
  churned: number;
  churnedByReason: Readonly<Record<string, number>>;
  activeAtStart: number;
  /** 0 to 1; `null` when there were no paying subscriptions at the start. */
  churnRate: number | null;
  revenue: MoneyByCurrency;
  series: readonly MonthMetrics[];
}

/** The reasons of `churned_by_reason`, in the order the panel writes them (every one has a text in en and es). */
export const CHURN_REASONS = [
  "too_expensive",
  "missing_features",
  "not_using",
  "switching",
  "other",
  "organization_closed",
  "admin",
  "provider_canceled",
  "unknown",
  "expired_unpaid",
  "expired",
] as const;
export type ChurnReason = (typeof CHURN_REASONS)[number];

/** The key of the text of a reason; one this web does not know yet (a new backend one) is written as "unknown". */
export const churnReasonKey = (reason: string): ChurnReason =>
  (CHURN_REASONS as readonly string[]).includes(reason) ? (reason as ChurnReason) : "unknown";

/** New customers that pay in the range: what the backend defines as `new_subscriptions + trials_converted`. */
export const newPayingCustomers = (
  view: Pick<MetricsView, "newSubscriptions" | "trialsConverted">,
) => view.newSubscriptions + view.trialsConverted;

/** The currencies of an amount, sorted, with their amounts: one line per currency. */
export function currencyLines(money: MoneyByCurrency): { currency: string; minor: number }[] {
  return Object.entries(money)
    .map(([currency, minor]) => ({ currency, minor }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

const digitsOf = (currency: string): number => {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
};

/** An amount in minor units written in its currency and the language of the person. */
export function formatMinor(minor: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
      minor / 10 ** digitsOf(currency),
    );
  } catch {
    return `${String(minor)} ${currency}`;
  }
}

/** A rate of 0 to 1 as a percent; `null` is "no data" and is written by the screen, never as 0 %. */
export function formatRate(rate: number | null, locale: string): string | null {
  return rate === null
    ? null
    : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(rate);
}

export const RANGE_PRESETS = ["30d", "90d", "12m", "custom"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

const PRESET_DAYS = { "30d": 30, "90d": 90, "12m": 365 } as const;
/** The longest range the backend accepts. */
export const MAX_RANGE_DAYS = 366;
const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface MetricsQuery {
  preset: RangePreset;
  /** `YYYY-MM-DD` (UTC): the first day of the range. */
  from: string;
  /** `YYYY-MM-DD` (UTC): the last day of the range, included. */
  to: string;
  mrrPastDue: "include" | "exclude";
  /** The custom dates were wrong (an order or a length the backend refuses): the default range is used. */
  invalidCustom: boolean;
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);
const timeOf = (day: string): number | null => {
  if (!DATE.test(day)) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(time) || dayOf(time) !== day ? null : time;
};

type Query = Readonly<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * What the address asks for: a preset (`?range=30d|90d|12m`) or `custom` with `from` and `to`, and `mrr=exclude` to leave
 * the grace days out of the MRR. Anything else is the default: the last 30 days, grace days counted. The panel never sends
 * the backend a range it would refuse (from after to, more than 366 days, a day in the future of the clock is allowed).
 */
export function parseMetricsQuery(query: Query, now: Date): MetricsQuery {
  const today = timeOf(dayOf(now.getTime())) ?? now.getTime();
  const mrrPastDue = first(query.mrr) === "exclude" ? "exclude" : "include";
  const asked = first(query.range);
  const rangeOf = (days: number) => ({ from: dayOf(today - (days - 1) * DAY), to: dayOf(today) });
  if (asked === "custom") {
    const from = timeOf(first(query.from) ?? "");
    const to = timeOf(first(query.to) ?? "");
    if (from !== null && to !== null && from <= to && (to - from) / DAY + 1 <= MAX_RANGE_DAYS)
      return {
        preset: "custom",
        from: dayOf(from),
        to: dayOf(to),
        mrrPastDue,
        invalidCustom: false,
      };
    return { preset: "30d", ...rangeOf(30), mrrPastDue, invalidCustom: true };
  }
  const preset: keyof typeof PRESET_DAYS = asked === "90d" || asked === "12m" ? asked : "30d";
  const days = PRESET_DAYS[preset];
  return { preset, ...rangeOf(days), mrrPastDue, invalidCustom: false };
}

/** The address of the panel for a query (the links of the range and of the toggle use it). */
export function metricsHref(query: MetricsQuery, base = "/platform/metrics"): string {
  const params = new URLSearchParams();
  if (query.preset !== "30d") params.set("range", query.preset);
  if (query.preset === "custom") {
    params.set("from", query.from);
    params.set("to", query.to);
  }
  if (query.mrrPastDue === "exclude") params.set("mrr", "exclude");
  const text = params.toString();
  return text === "" ? base : `${base}?${text}`;
}

/** The query of the call to the backend: dates alone (the whole day, UTC) and the MRR switch. */
export const backendQueryOf = (query: MetricsQuery): Record<string, string> => ({
  from: query.from,
  to: query.to,
  mrr_past_due: query.mrrPastDue,
});

/** A cell of the CSV: quoted when it needs it, and never read as a formula by a spreadsheet. */
export function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) && typeof value === "string" ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * The CSV of the panel: one row per number, `section,metric,currency,value`, with the amounts in minor units (what the
 * backend sends) and one row per currency (never added). It is built on the server from the same view the page shows.
 */
export function toCsv(view: MetricsView): string {
  const rows: (string | number | null)[][] = [["section", "metric", "currency", "value"]];
  const money = (section: string, metric: string, amounts: MoneyByCurrency) => {
    for (const { currency, minor } of currencyLines(amounts))
      rows.push([section, metric, currency, minor]);
  };
  const plain = (section: string, metric: string, value: number | null) => {
    rows.push([section, metric, "", value]);
  };
  rows.push(["range", "from", "", view.range.from], ["range", "to", "", view.range.to]);
  rows.push(["range", "mrr_past_due", "", view.mrrPastDue]);
  money("now", "mrr", view.mrr);
  money("now", "arr", view.arr);
  plain("now", "active", view.counts.active);
  plain("now", "trialing", view.counts.trialing);
  plain("now", "past_due", view.counts.pastDue);
  plain("now", "cancel_scheduled", view.counts.cancelScheduled);
  plain("now", "paused", view.counts.paused);
  plain("now", "complimentary_active", view.complimentaryActive);
  plain("now", "paid_seats", view.paidSeats);
  plain("range", "new_subscriptions", view.newSubscriptions);
  plain("range", "trials_started", view.trialsStarted);
  plain("range", "trials_converted", view.trialsConverted);
  plain("range", "new_paying_customers", newPayingCustomers(view));
  plain("range", "conversion_rate", view.conversionRate);
  plain("range", "churned", view.churned);
  plain("range", "active_at_start", view.activeAtStart);
  plain("range", "churn_rate", view.churnRate);
  money("range", "revenue", view.revenue);
  for (const reason of Object.keys(view.churnedByReason))
    plain("churned_by_reason", reason, view.churnedByReason[reason] ?? 0);
  for (const plan of view.plans) {
    plain("plan_subscribers", plan.planCode, plan.subscribers);
    plain("plan_paid_seats", plan.planCode, plan.paidSeats);
    money("plan_mrr", plan.planCode, plan.mrr);
  }
  for (const month of view.series) {
    plain("month_new", month.month, month.new);
    plain("month_churned", month.month, month.churned);
    money("month_revenue", month.month, month.revenue);
  }
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
