import type { ApiIssue } from "@/lib/api-error";
import { fromMinorUnits, minorDigits, toMinorUnits } from "./money";
import {
  INTERVALS,
  PRICE_TYPES,
  type Interval,
  type PriceType,
  type PriceView,
} from "./plan-rules";

/**
 * What the editor of a price holds while the person types, and how it becomes the body of `POST /plan_price/add`. The
 * amount stays text until it is checked here; the backend judges again. Pure. (`plan-draft.ts` re-exports it.)
 */

const issue = (field: string, code: string, params?: ApiIssue["params"]): ApiIssue => ({
  field,
  code,
  ...(params === undefined ? {} : { params }),
});

/** A whole number typed as text between `min` and `max`, or `null`. */
export function readWhole(text: string, min: number, max: number): number | null {
  if (!/^\d{1,10}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

export interface PriceDraft {
  type: PriceType;
  /** What the person typed, in decimals. With `perSeat`, what ONE person costs. */
  amount: string;
  /** Charged per person, not per company. A lifetime price never is, whatever was chosen before changing the type. */
  perSeat: boolean;
  interval: Interval;
  intervalCount: string;
  periodCount: string;
  trialDays: string;
}

export const EMPTY_PRICE: PriceDraft = {
  type: "recurring",
  amount: "",
  perSeat: false,
  interval: "month",
  intervalCount: "1",
  periodCount: "12",
  trialDays: "0",
};

/** The draft of a price that exists, to change it (the amount comes back as a decimal text). */
export function priceDraftOf(price: PriceView, decimal: "." | ","): PriceDraft {
  return {
    type: price.type,
    amount: fromMinorUnits(price.amount, minorDigits(price.currency), decimal),
    perSeat: price.perSeat,
    interval: price.interval ?? "month",
    intervalCount: String(price.intervalCount),
    periodCount: String(price.periodCount ?? 12),
    trialDays: String(price.trialDays),
  };
}

/** Whether the price a draft makes is charged per person: what was chosen, except for a lifetime price. */
export const isPerSeat = (draft: Pick<PriceDraft, "type" | "perSeat">): boolean =>
  draft.perSeat && draft.type !== "lifetime";

export type PriceCheck =
  | { ok: true; body: Record<string, unknown>; preview: PriceView }
  | { ok: false; issues: ApiIssue[] };

/**
 * The body of `POST /plan_price/add` from what was typed: the amount is converted once to minor units, and the fields
 * that do not belong to the type (an interval for a lifetime price, periods for a recurring one) are left out.
 */
export function checkPrice(
  draft: PriceDraft,
  context: { planId: number; currency: string; decimal: "." | ","; digits: number },
): PriceCheck {
  const issues: ApiIssue[] = [];
  const amount = toMinorUnits(draft.amount, context.decimal, context.digits);
  if (draft.amount.trim() === "") issues.push(issue("amount", "required"));
  else if (amount === null || amount <= 0) issues.push(issue("amount", "invalid"));
  const recurring = draft.type !== "lifetime";
  const count = readWhole(draft.intervalCount, 1, 366);
  if (recurring && count === null)
    issues.push(issue("interval_count", "out_of_range", { min: 1, max: 366 }));
  const periods = readWhole(draft.periodCount, 1, 1200);
  if (draft.type === "prepaid" && periods === null)
    issues.push(issue("period_count", "out_of_range", { min: 1, max: 1200 }));
  const trial = draft.type === "recurring" ? readWhole(draft.trialDays, 0, 366) : 0;
  if (trial === null) issues.push(issue("trial_days", "out_of_range", { min: 0, max: 366 }));
  if (issues.length > 0 || amount === null) return { ok: false, issues };
  const body: Record<string, unknown> = {
    plan_id: context.planId,
    type: draft.type,
    amount,
    // An edit writes the whole price again: without it, a price per person would become one per company
    per_seat: isPerSeat(draft),
    currency: context.currency,
    ...(recurring ? { interval: draft.interval, interval_count: count } : {}),
    ...(draft.type === "prepaid" ? { period_count: periods } : {}),
    trial_days: trial ?? 0,
  };
  return {
    ok: true,
    body,
    preview: {
      id: 0,
      type: draft.type,
      amount,
      perSeat: isPerSeat(draft),
      currency: context.currency,
      interval: recurring ? draft.interval : null,
      intervalCount: recurring ? (count ?? 1) : 1,
      periodCount: draft.type === "prepaid" ? periods : null,
      trialDays: trial ?? 0,
      status: "active",
    },
  };
}

export const isPriceType = (value: string): value is PriceType =>
  (PRICE_TYPES as readonly string[]).includes(value);
export const isInterval = (value: string): value is Interval =>
  (INTERVALS as readonly string[]).includes(value);
