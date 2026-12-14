import type { ApiIssue } from "@/lib/api-error";

/**
 * The AI of a plan (phase 3, step 2): the parts of a plan the section "Artificial intelligence" of the editor shows, read
 * out of the generic lists (features, limits, credits) and put back when the plan is saved. No new data: a feature
 * `ai_advanced`, the features `ai_<piece>`, the credits of type `ai` with what is kept and what may be owed, and the limits
 * of the sources. Also the worst case of the plan, the same rule as the backend (`GET /ai/margins`). Pure.
 */

/** The credit type of the AI. */
export const AI_CREDIT = "ai";
/** The feature of the advanced level. */
export const ADVANCED_FEATURE = "ai_advanced";
/** The pieces a plan may have to include (`AI.PLAN_FEATURES` of the backend); each one is the feature `ai_<piece>`. */
export const AI_PLAN_PIECES = ["attachments", "agents", "complete", "search", "share"] as const;
export type AiPlanPiece = (typeof AI_PLAN_PIECES)[number];
/** The limits of the sources (the module rag); without one, there is no such limit. */
export const RAG_DOCUMENTS = "rag.documents";
export const RAG_STORAGE_MB = "rag.storage_mb";

const MAX_WHOLE = 2 ** 31;
const LIMIT_MAX = 4_294_967_295;

export const pieceFeature = (piece: AiPlanPiece): string => `ai_${piece}`;
const PIECE_FEATURES = new Set<string>(AI_PLAN_PIECES.map(pieceFeature));

/** What the AI section holds while the person types; numbers stay text until they are checked. */
export interface PlanAiDraft {
  advanced: boolean;
  /** The pieces the plan includes. */
  pieces: AiPlanPiece[];
  /** Credits of AI each period; empty: the plan gives none. */
  credits: string;
  /** The most unused credits kept for the next period; empty or 0: they expire. */
  rollover: string;
  /** The most credits used and paid at the end of the period; empty or 0: off. */
  overage: string;
  /** Empty: no limit. */
  documents: string;
  storageMb: string;
}

export const EMPTY_AI: PlanAiDraft = {
  advanced: false,
  pieces: [],
  credits: "",
  rollover: "",
  overage: "",
  documents: "",
  storageMb: "",
};

/** The keys the AI section owns: the generic lists of the editor do not show them. */
export const isAiFeature = (feature: string): boolean =>
  feature === ADVANCED_FEATURE || PIECE_FEATURES.has(feature);
export const isAiLimit = (metric: string): boolean =>
  metric === RAG_DOCUMENTS || metric === RAG_STORAGE_MB;
export const isAiCredit = (type: string): boolean => type === AI_CREDIT;

/** The AI section of a saved plan, read from its features, limits and credits. */
export function aiDraftOf(plan: {
  features: readonly string[];
  limits: readonly { metric: string; limit: number }[];
  credits: readonly { type: string; credits: number; rolloverMax?: number; overageMax?: number }[];
}): PlanAiDraft {
  const credit = plan.credits.find((row) => isAiCredit(row.type));
  const limit = (metric: string) => plan.limits.find((row) => row.metric === metric);
  const text = (value: number | undefined) =>
    value === undefined || value === 0 ? "" : String(value);
  return {
    advanced: plan.features.includes(ADVANCED_FEATURE),
    pieces: AI_PLAN_PIECES.filter((piece) => plan.features.includes(pieceFeature(piece))),
    credits: credit === undefined ? "" : String(credit.credits),
    rollover: text(credit?.rolloverMax),
    overage: text(credit?.overageMax),
    documents: limit(RAG_DOCUMENTS) === undefined ? "" : String(limit(RAG_DOCUMENTS)?.limit),
    storageMb: limit(RAG_STORAGE_MB) === undefined ? "" : String(limit(RAG_STORAGE_MB)?.limit),
  };
}

/** A whole number typed as text, `null` when it is empty, `undefined` when it is not a whole number in range. */
function optionalWhole(text: string, max: number): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  if (!/^\d{1,10}$/.test(value)) return undefined;
  const number = Number(value);
  return number <= max ? number : undefined;
}

/** The problems of the AI section, in codes the editor already has a text for. */
export function aiIssues(ai: PlanAiDraft): ApiIssue[] {
  const issues: ApiIssue[] = [];
  for (const [field, text, max] of [
    ["ai.credits", ai.credits, MAX_WHOLE],
    ["ai.rollover", ai.rollover, MAX_WHOLE],
    ["ai.overage", ai.overage, MAX_WHOLE],
    ["ai.documents", ai.documents, LIMIT_MAX],
    ["ai.storageMb", ai.storageMb, LIMIT_MAX],
  ] as const) {
    if (optionalWhole(text, max) === undefined) issues.push({ field, code: "invalid" });
  }
  return issues;
}

/** The AI part of the body of `POST /plan/add` and `PUT /plan/edit`, to merge with the generic lists. */
export function aiBody(ai: PlanAiDraft): {
  features: string[];
  limits: Record<string, number>;
  credits: Record<string, number>;
  rollover: Record<string, number>;
  overage: Record<string, number>;
} {
  const credits = optionalWhole(ai.credits, MAX_WHOLE);
  const documents = optionalWhole(ai.documents, LIMIT_MAX);
  const storage = optionalWhole(ai.storageMb, LIMIT_MAX);
  const limits: Record<string, number> = {};
  if (typeof documents === "number") limits[RAG_DOCUMENTS] = documents;
  if (typeof storage === "number") limits[RAG_STORAGE_MB] = storage;
  // The backend keeps and lends only credits the plan gives: without them, nothing is kept or owed
  const gives = typeof credits === "number" && credits > 0;
  return {
    features: [...(ai.advanced ? [ADVANCED_FEATURE] : []), ...ai.pieces.map(pieceFeature)],
    limits,
    credits: typeof credits === "number" ? { [AI_CREDIT]: credits } : {},
    rollover: gives ? { [AI_CREDIT]: optionalWhole(ai.rollover, MAX_WHOLE) ?? 0 } : {},
    overage: gives ? { [AI_CREDIT]: optionalWhole(ai.overage, MAX_WHOLE) ?? 0 } : {},
  };
}

/** How many times the monthly credits the plan keeps (1 000 kept of 500 a month: up to 2×), or `null`. */
export function rolloverTimes(ai: Pick<PlanAiDraft, "credits" | "rollover">): number | null {
  const credits = optionalWhole(ai.credits, MAX_WHOLE);
  const kept = optionalWhole(ai.rollover, MAX_WHOLE);
  if (typeof credits !== "number" || credits <= 0 || typeof kept !== "number" || kept <= 0)
    return null;
  return Math.round(((credits + kept) / credits) * 10) / 10;
}

/** What `GET /ai/margins` says that the worst case of a plan needs. */
export interface MarginsView {
  /** US dollars a credit may cost in the most expensive model that is not blocked. */
  worstUsdPerCredit: number;
  /** The most of the price of a period its AI may cost (35 by default). */
  planMaxPercent: number;
  /** The entry of this plan, when it is saved and has a price. */
  plan: {
    priceUsd: number | null;
    lifetime: boolean;
    credits: number;
    maxAiCostUsd: number;
    advancedAi: boolean;
    freeModelsOnly: boolean;
  } | null;
}

export type WorstCase =
  | { kind: "none" }
  | { kind: "free" }
  | { kind: "lifetime"; costUsd: number }
  | { kind: "unknown_price"; costUsd: number }
  | {
      kind: "checked";
      costUsd: number;
      priceUsd: number;
      percent: number;
      ok: boolean;
      maxPercent: number;
    };

/**
 * Rule 4 of "never at a loss" (decision d15), as the backend checks it: the credits of a period, all spent in the most
 * expensive model the plan may use, against the price of that period. A free plan only uses models that cost nothing.
 * `priceUsd`: the price of one period in dollars (0: free; `null`: not known yet, a currency without a rate).
 */
export function worstCase(
  ai: PlanAiDraft,
  margins: MarginsView,
  priceUsd: number | null,
): WorstCase {
  const credits = optionalWhole(ai.credits, MAX_WHOLE);
  if (typeof credits !== "number" || credits === 0) return { kind: "none" };
  const saved = margins.plan;
  if (priceUsd === 0 || saved?.freeModelsOnly === true) return { kind: "free" };
  // The saved plan tells the cost of a credit for its level; with another level, the worst of all
  const perCredit =
    saved !== null && saved.credits > 0 && saved.advancedAi === ai.advanced
      ? saved.maxAiCostUsd / saved.credits
      : margins.worstUsdPerCredit;
  const costUsd = credits * perCredit;
  if (saved?.lifetime === true) return { kind: "lifetime", costUsd };
  if (priceUsd === null || priceUsd < 0) return { kind: "unknown_price", costUsd };
  const percent = (costUsd / priceUsd) * 100;
  return {
    kind: "checked",
    costUsd,
    priceUsd,
    percent,
    ok: percent <= margins.planMaxPercent + 1e-9,
    maxPercent: margins.planMaxPercent,
  };
}
