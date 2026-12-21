import type { ApiIssue } from "@/lib/api-error";
import {
  EMPTY_AI,
  aiBody,
  aiDraftOf,
  aiIssues,
  isAiCredit,
  isAiFeature,
  isAiLimit,
  type PlanAiDraft,
} from "./plan-ai";
import { LIMIT_PERIODS, metricBase, type PlanView, type PriceView } from "./plan-rules";
import { readWhole } from "./price-draft";

export * from "./price-draft";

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
/** The metric that makes a plan an agency plan: how many client workspaces the company may have. */
export const AGENCY_METRIC = "client_workspaces";
/** The metric of the people a company may have (a price per person counts the seats it bought instead). */
export const PEOPLE_METRIC = "members";
const isCompanyLimit = (metric: string): boolean =>
  metric === AGENCY_METRIC || metric === PEOPLE_METRIC;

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
  /** Kept as the plan has them (the editor does not change them for other credits than the AI's). */
  rollover?: number;
  overage?: number;
}
export interface PlanDraft {
  name: string;
  /** A new plan only: the code never changes after it is created. */
  code: string;
  description: string;
  isPublic: boolean;
  isDefault: boolean;
  features: string[];
  /** The most people a company may have; empty: no maximum. */
  members: string;
  /** The client workspaces of an agency; empty: the plan is not for agencies. */
  clientWorkspaces: string;
  /** Every other limit. */
  limits: LimitRow[];
  credits: CreditRow[];
  /** The section "Artificial intelligence": its keys are not in the lists above. */
  ai: PlanAiDraft;
}

export const EMPTY_DRAFT: PlanDraft = {
  name: "",
  code: "",
  description: "",
  isPublic: true,
  isDefault: false,
  features: [],
  members: "",
  clientWorkspaces: "",
  limits: [],
  credits: [],
  ai: EMPTY_AI,
};

/** The draft of an existing plan. */
export function draftOf(plan: PlanView): PlanDraft {
  const limitText = (metric: string): string => {
    const found = plan.limits.find((limit) => limit.metric === metric);
    return found === undefined ? "" : String(found.limit);
  };
  return {
    name: plan.name,
    code: plan.code,
    description: plan.description ?? "",
    isPublic: plan.isPublic,
    isDefault: plan.isDefault,
    features: plan.features.filter((feature) => !isAiFeature(feature)),
    members: limitText(PEOPLE_METRIC),
    clientWorkspaces: limitText(AGENCY_METRIC),
    limits: plan.limits
      .filter((limit) => !isAiLimit(limit.metric) && !isCompanyLimit(limit.metric))
      .map((limit) => ({
        name: metricBase(limit.metric, limit.period),
        period: limit.period,
        limit: String(limit.limit),
      })),
    credits: plan.credits
      .filter((credit) => !isAiCredit(credit.type))
      .map((credit) => ({
        type: credit.type,
        credits: String(credit.credits),
        rollover: credit.rolloverMax ?? 0,
        overage: credit.overageMax ?? 0,
      })),
    ai: aiDraftOf(plan),
  };
}

/** The metric the backend stores: `exports` and `month` is `exports_per_month`; a `lifetime` limit keeps the bare name. */
export const metricOf = (row: Pick<LimitRow, "name" | "period">): string =>
  row.period === "lifetime" ? row.name.trim() : `${row.name.trim()}_per_${row.period}`;

/** The limits that have a field of their own, as the backend names them; one left empty is not sent. */
function companyLimits(
  draft: Pick<PlanDraft, "members" | "clientWorkspaces">,
): Record<string, number> {
  const typed = [
    [PEOPLE_METRIC, draft.members],
    [AGENCY_METRIC, draft.clientWorkspaces],
  ] as const;
  const limits: Record<string, number> = {};
  for (const [metric, text] of typed) {
    const value = readWhole(text, 0, LIMIT_MAX);
    if (text.trim() !== "" && value !== null) limits[metric] = value;
  }
  return limits;
}

const issue = (field: string, code: string, params?: ApiIssue["params"]): ApiIssue => ({
  field,
  code,
  ...(params === undefined ? {} : { params }),
});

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
  for (const [field, least] of [
    ["members", 1],
    ["clientWorkspaces", 0],
  ] as const) {
    const text = draft[field];
    if (text.trim() !== "" && readWhole(text, least, LIMIT_MAX) === null)
      issues.push(issue(field, "invalid"));
  }
  const metrics = draft.limits.map(metricOf);
  // Each limit has its own field, so the problem goes beside it; a name that could not be one is of the whole list
  if (metrics.some((metric) => !KEY.test(metric))) issues.push(issue("limits", "invalid"));
  else if (new Set(metrics).size !== metrics.length) issues.push(issue("limits", "duplicate"));
  for (const [index, row] of draft.limits.entries())
    if (readWhole(row.limit, 0, LIMIT_MAX) === null)
      issues.push(
        issue(`limits.${metrics[index] ?? ""}`, row.limit.trim() === "" ? "required" : "invalid"),
      );
  // A kind of credit left empty is one the plan does not give
  for (const row of draft.credits)
    if (row.credits.trim() !== "" && readWhole(row.credits, 0, 2 ** 31) === null)
      issues.push(issue(`credits.${row.type.trim()}`, "invalid"));
  if (draft.credits.some((row) => !KEY.test(row.type.trim())))
    issues.push(issue("credits", "invalid"));
  else if (new Set(draft.credits.map((row) => row.type.trim())).size !== draft.credits.length)
    issues.push(issue("credits", "duplicate"));
  if (draft.features.some((feature) => !KEY.test(feature)))
    issues.push(issue("features", "invalid"));
  // A key typed in a generic list that has its own field: the people, the client workspaces and the ones of the AI
  if (draft.features.some(isAiFeature)) issues.push(issue("features", "duplicate"));
  if (metrics.some((metric) => isAiLimit(metric) || isCompanyLimit(metric)))
    issues.push(issue("limits", "duplicate"));
  if (draft.credits.some((row) => isAiCredit(row.type.trim())))
    issues.push(issue("credits", "duplicate"));
  issues.push(...aiIssues(draft.ai));
  return issues;
}

/** The body of `POST /plan/add` and `PUT /plan/edit`. The code goes only when the plan is new. */
export function planBody(draft: PlanDraft, creating: boolean): Record<string, unknown> {
  const ai = aiBody(draft.ai);
  const limits: Record<string, number> = {};
  for (const row of draft.limits) limits[metricOf(row)] = Number(row.limit);
  const credits: Record<string, number> = {};
  // The backend sets what is kept and owed of every credit at once: the ones the editor does not show go back as they were
  const rollover: Record<string, number> = {};
  const overage: Record<string, number> = {};
  for (const row of draft.credits.filter((item) => item.credits.trim() !== "")) {
    const type = row.type.trim();
    credits[type] = Number(row.credits);
    if (Number(row.credits) > 0 && (row.rollover ?? 0) > 0) rollover[type] = row.rollover ?? 0;
    if (Number(row.credits) > 0 && (row.overage ?? 0) > 0) overage[type] = row.overage ?? 0;
  }
  return {
    ...(creating ? { code: draft.code.trim() } : {}),
    name: draft.name.trim(),
    description: draft.description.trim() === "" ? null : draft.description.trim(),
    is_public: draft.isPublic,
    is_default: draft.isDefault,
    limits: { ...companyLimits(draft), ...limits, ...ai.limits },
    features: [...draft.features, ...ai.features],
    credits: { ...credits, ...ai.credits },
    credits_rollover: { ...rollover, ...ai.rollover },
    credits_overage: { ...overage, ...ai.overage },
  };
}

/** The limits say it is a plan for agencies: a price per person would apply to each of their clients too. */
export const isAgencyPlan = (limits: readonly { metric: string }[]): boolean =>
  limits.some((limit) => limit.metric === AGENCY_METRIC);

/**
 * The name and description a visitor reads on the price page: the translation typed for the language of the page, or
 * the original where that one is empty.
 */
export function readerTexts(
  draft: PlanDraft,
  translated: Readonly<{ name: string; description: string }>,
): PlanDraft {
  return {
    ...draft,
    name: translated.name.trim() === "" ? draft.name : translated.name,
    description: translated.description.trim() === "" ? draft.description : translated.description,
  };
}

/**
 * The plan as the live preview draws it: the typed name, description, limits and features, and the prices it already has.
 * A half-typed limit is left out until it is a number.
 */
export function previewOf(
  draft: PlanDraft,
  prices: readonly PriceView[],
  currency: string,
  names?: PlanView["names"],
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
    features: [...draft.features, ...aiBody(draft.ai).features],
    limits: [
      ...Object.entries(companyLimits(draft)).map(([metric, limit]) => ({
        metric,
        limit,
        period: "lifetime" as const,
      })),
      ...draft.limits.flatMap((row) => {
        const value = readWhole(row.limit, 0, LIMIT_MAX);
        return value === null || row.name.trim() === ""
          ? []
          : [{ metric: metricOf(row), limit: value, period: row.period }];
      }),
    ],
    credits: draft.credits
      .flatMap((row) => {
        const value = readWhole(row.credits, 0, 2 ** 31);
        return value === null || row.type.trim() === ""
          ? []
          : [{ type: row.type.trim(), credits: value }];
      })
      .concat(
        Object.entries(aiBody(draft.ai).credits).map(([type, credits]) => ({ type, credits })),
      ),
    activeSubscribers: 0,
    trialSubscribers: 0,
    translations: {},
    ...(names === undefined ? {} : { names }),
  };
}
