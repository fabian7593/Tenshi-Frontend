/**
 * 5b, P17: the models the agents use and the exam each one passes before it works in the app (backend 3.1.23, d30 and
 * d31). Pure: what the page of the platform shows and when it asks before it starts another exam.
 */

/**
 * fit: it passed; unfit: below the minimum, or it failed a task of safety; no_tools: it does not know how to use tools;
 * examining; not_examined; exempt: it is not examined (the exams are off).
 */
export const MODEL_STATES = [
  "fit",
  "unfit",
  "no_tools",
  "examining",
  "not_examined",
  "exempt",
] as const;
export type ModelState = (typeof MODEL_STATES)[number];

/** A task the model failed: what was asked, what it had to do and what it did (the backend writes the last two in English). */
export interface ExamFailure {
  id: string;
  skill: string;
  request: string;
  expected: string;
  did: string;
  /** How many of the times it was asked it failed. */
  failed: number;
  asked: number;
}

export interface ExamResult {
  percent: number;
  passed: number;
  total: number;
  safetyFailures: number;
  skills: readonly { skill: string; passed: number; total: number }[];
  failures: readonly ExamFailure[];
  finishedAt: string;
}

/** One model the agents use. */
export interface ExaminedModel {
  /** Its first profile of the configuration: what starts its exam. */
  profile: string;
  profiles: readonly string[];
  provider: string;
  model: string;
  /** It runs on the server of the SaaS: an exam costs nothing. */
  free: boolean;
  state: ModelState;
  /** It may work in the app now. */
  allowed: boolean;
  exam: ExamResult | null;
  /** The exam that waits or runs now. */
  progress: { done: number; total: number } | null;
  /** The last exam could not be done: the provider did not answer. */
  error: string | null;
  /** About what another exam costs in US dollars (`null`: the model has no price in the configuration). */
  costUsd: number | null;
}

/** `GET /ai/exams`: what the configuration asks for and the models. */
export interface ExamsView {
  /** The agents use a model of their own (its profile), or the ones of the chat (`null`). */
  agentsProfile: string | null;
  mode: "required" | "warn" | "off";
  minPercent: number;
  canStart: boolean;
  models: readonly ExaminedModel[];
}

/** The profile of a model as the backend takes it. */
export const PROFILE_NAME = /^[A-Za-z0-9._-]{1,64}$/;

/** The tone of the state of a model. */
export function stateTone(state: ModelState): "success" | "danger" | "warning" | "neutral" {
  if (state === "fit") return "success";
  if (state === "unfit" || state === "no_tools") return "danger";
  return state === "exempt" ? "neutral" : "warning";
}

/** Some model is being examined: the page reads the results again until it ends. */
export const examsPending = (view: Pick<ExamsView, "models">) =>
  view.models.some((model) => model.progress !== null);

/** Another exam asks first when it costs money, or when nobody knows how much. */
export const asksCost = (model: Pick<ExaminedModel, "free" | "costUsd">) =>
  !model.free && model.costUsd !== 0;
