import type { ApiIssue } from "@/lib/api-error";
import { fromMinorUnits, minorDigits, toMinorUnits } from "./money";
import {
  INTERVALS,
  PRICE_TYPES,
  metricBase,
  type Interval,
  LIMIT_PERIODS,
  type PlanView,
  type PriceType,
  type PriceView,
} from "./plan-rules";

/**
 * What the plan editor holds while the person types, and how it becomes the body the backend wants (`POST /plan/add`,
 * `PUT /plan/edit`, `POST /plan_price/add`). Every number is text until it is checked here, so a half-typed value never
 * becomes a wrong number. The backend judges again; these checks only save a round trip. Pure.
 */

export const PLAN_NAME_MAX = 150;
export const PLAN_DESCRIPTION_MAX = 500;
/** `PLAN_CODE` of the backend: lower case letters, digits, "_" or "-", at most 50, starting with a letter or digit. */
export const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
/** A metric, a feature or a credit type (`KEY` of the backend): letters, digits, "_" and ".", at most 100. */
export const KEY = /^[A-Za-z][A-Za-z0-9_.]{0,99}$/;
export const LIMIT_MAX = 4_294_967_295;

/** The periods a limit can have: the backend reads the period from the end of the metric (`_per_week`); else `lifetime`. */
export const METRIC_PERIODS = LIMIT_PERIODS;

export interface LimitRow {
  /** The metric without its period (`exports`). */
  name: string;
  period: (typeof METRIC_PERIODS)[number];
  limit: string;
}
export interface CreditRow {
  type: string;
  credits: string;
}
export interface PlanDraft {
  name: string;
  /** A new plan only: the code never changes after it is created. */
  code: string;
  description: string;
  isPublic: boolean;
  isDefault: boolean;
  features: string[];
  limits: LimitRow[];
  credits: CreditRow[];
}

export const EMPTY_DRAFT: PlanDraft = {
  name: "",
  code: "",
  description: "",
  isPublic: true,
  isDefault: false,
  features: [],
  limits: [],
  credits: [],
};

/** The draft of an existing plan. */
export function draftOf(plan: PlanView): PlanDraft {
  return {
    name: plan.name,
    code: plan.code,
    description: plan.description ?? "",
    isPublic: plan.isPublic,
    isDefault: plan.isDefault,
    features: [...plan.features],
    limits: plan.limits.map((limit) => ({
      name: metricBase(limit.metric, limit.period),
      period: limit.period,
      limit: String(limit.limit),
    })),
    credits: plan.credits.map((credit) => ({ type: credit.type, credits: String(credit.credits) })),
  };
}

/** The metric the backend stores: `exports` and `month` is `exports_per_month`; a `lifetime` limit keeps the bare name. */
export const metricOf = (row: Pick<LimitRow, "name" | "period">): string =>
  row.period === "lifetime" ? row.name.trim() : `${row.name.trim()}_per_${row.period}`;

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

/** The problems of a draft, in the codes the screens already have a text for. Empty: it can be sent. */
export function draftIssues(draft: PlanDraft, creating: boolean): ApiIssue[] {
  const issues: ApiIssue[] = [];
  const name = draft.name.trim();
  if (name === "") issues.push(issue("name", "required"));
  else if (name.length > PLAN_NAME_MAX)
    issues.push(issue("name", "too_long", { max: PLAN_NAME_MAX }));
  if (creating) {
    const code = draft.code.trim();
    if (code === "") issues.push(issue("code", "required"));
    else if (!PLAN_CODE.test(code)) issues.push(issue("code", "format"));
  }
  if (draft.description.length > PLAN_DESCRIPTION_MAX)
    issues.push(issue("description", "too_long", { max: PLAN_DESCRIPTION_MAX }));
  const metrics = draft.limits.map(metricOf);
  const badLimit = draft.limits.some(
    (row, index) => !KEY.test(metrics[index] ?? "") || readWhole(row.limit, 0, LIMIT_MAX) === null,
  );
  if (badLimit) issues.push(issue("limits", "invalid"));
  else if (new Set(metrics).size !== metrics.length) issues.push(issue("limits", "duplicate"));
  const badCredit = draft.credits.some(
    (row) => !KEY.test(row.type.trim()) || readWhole(row.credits, 0, 2 ** 31) === null,
  );
  if (badCredit) issues.push(issue("credits", "invalid"));
  else if (new Set(draft.credits.map((row) => row.type.trim())).size !== draft.credits.length)
    issues.push(issue("credits", "duplicate"));
  if (draft.features.some((feature) => !KEY.test(feature)))
    issues.push(issue("features", "invalid"));
  return issues;
}

/** The body of `POST /plan/add` and `PUT /plan/edit`. The code goes only when the plan is new. */
export function planBody(draft: PlanDraft, creating: boolean): Record<string, unknown> {
  const limits: Record<string, number> = {};
  for (const row of draft.limits) limits[metricOf(row)] = Number(row.limit);
  const credits: Record<string, number> = {};
  for (const row of draft.credits) credits[row.type.trim()] = Number(row.credits);
  return {
    ...(creating ? { code: draft.code.trim() } : {}),
    name: draft.name.trim(),
    description: draft.description.trim() === "" ? null : draft.description.trim(),
    is_public: draft.isPublic,
    is_default: draft.isDefault,
    limits,
    features: draft.features,
    credits,
  };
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

/** The metric that makes a plan an agency plan: how many client workspaces the company may have. */
export const AGENCY_METRIC = "client_workspaces";

/** The limits say it is a plan for agencies: a price per person would apply to each of their clients too. */
export const isAgencyPlan = (limits: readonly { metric: string }[]): boolean =>
  limits.some((limit) => limit.metric === AGENCY_METRIC);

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

/**
 * The plan as the live preview draws it: the typed name, description, limits and features, and the prices it already has.
 * A half-typed limit is left out until it is a number.
 */
export function previewOf(
  draft: PlanDraft,
  prices: readonly PriceView[],
  currency: string,
): PlanView {
  return {
    id: 0,
    code: draft.code.trim() === "" ? "new" : draft.code.trim(),
    name: draft.name.trim() === "" ? "…" : draft.name.trim(),
    description: draft.description.trim() === "" ? null : draft.description.trim(),
    isDefault: draft.isDefault,
    isPublic: draft.isPublic,
    status: "active",
    prices: prices.filter((price) => price.currency === currency),
    features: draft.features,
    limits: draft.limits.flatMap((row) => {
      const value = readWhole(row.limit, 0, LIMIT_MAX);
      return value === null || row.name.trim() === ""
        ? []
        : [{ metric: metricOf(row), limit: value, period: row.period }];
    }),
    credits: draft.credits.flatMap((row) => {
      const value = readWhole(row.credits, 0, 2 ** 31);
      return value === null || row.type.trim() === ""
        ? []
        : [{ type: row.type.trim(), credits: value }];
    }),
    activeSubscribers: 0,
    trialSubscribers: 0,
    translations: {},
  };
}
