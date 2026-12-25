/**
 * Step 5, the agents (backend 3.1.22): what the screens of the agents decide without the network. The catalog
 * (`GET /ai/agents`) and the runs (`/ai/runs`) as the screens use them, the form of an agent checked before it is sent,
 * the steps that arrive live (each one once), the cap of a run and what a call that waits for an approval will do.
 */

import type { RunKind } from "./run-knowledge";

export const FIELD_KINDS = ["text", "long_text", "number", "choice"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** One field of the form of an agent, with its label in the language of the person (the backend writes it). */
export interface AgentFieldView {
  name: string;
  kind: FieldKind;
  required: boolean;
  label: string;
  placeholder: string | null;
  /** The most characters of a text, or the highest number. */
  max: number | null;
  /** The lowest number (only a number). */
  min: number | null;
  /** The options of a choice. */
  choices: readonly string[] | null;
}

/** An agent of the catalog: what it does, its form, about how many credits it uses and whether it asks first. */
export interface AgentView {
  name: string;
  title: string;
  description: string;
  fields: readonly AgentFieldView[];
  estimateCredits: number;
  usesApp: boolean;
  asksApproval: boolean;
  /** 3.1.27: what it may look in if the person lets it (empty: only what its form asks, and the app if it uses it). */
  knowledge: readonly RunKind[];
  /** 5b: why it cannot start now: its model did not pass the exam of the agents, or is taking it (`null`: it can). */
  unavailable: "model_not_fit" | "model_examining" | null;
}

export interface AgentCatalog {
  agents: readonly AgentView[];
  /** The cap a run gets when it says none (`null`: none), and the highest one it may ask for. */
  maxCredits: { default: number | null; max: number };
}

export const RUN_STATES = ["queued", "running", "paused", "completed", "failed"] as const;
export type RunState = (typeof RUN_STATES)[number];

export type PauseReason = "budget" | "approval" | "user" | "limit" | "stalled";

/** Why a run waits and what it needs, as the backend says it. */
export interface RunPause {
  reason: PauseReason;
  /** The message of the backend (in English): the screens write their own text from the reason and the detail. */
  message: string;
  detail: Readonly<Record<string, unknown>>;
}

/** One step of a run: an agent that answered, a tool, a question... with its credits. */
export interface RunStepView {
  index: number;
  agent: string;
  kind: string;
  status: string;
  summary: string | null;
  credits: number;
  tools: readonly { name: string; status: string }[];
}

/** A run of an agent: its state, its credits and cap, its result or why it stopped. */
export interface RunView {
  id: string;
  /** The name of the agent of the catalog, or CHAT_RUN: a change the chat asked to make (5b). */
  name: string;
  /** The conversation it belongs to: the one of the chat, or its own. */
  conversationId: string | null;
  status: RunState;
  pause: RunPause | null;
  isPartial: boolean;
  closeReason: string | null;
  cancelRequested: boolean;
  output: string | null;
  outputPreview: string | null;
  error: string | null;
  stepsCount: number;
  maxCredits: number | null;
  credits: number;
  /** 3.1.27: what it was let to look in; `null` for a run that cannot choose it. */
  knowledge: readonly RunKind[] | null;
  createdDate: string;
  finishedDate: string | null;
  steps: readonly RunStepView[];
}

/** 5b: the run of a change the chat wants to make in the app; only the chat begins it, so it is not in the catalog. */
export const CHAT_RUN = "chat";
/** The highest cap the backend takes, for a run whose catalog was not read. */
export const CAP_LIMIT = 2_147_483_647;

/** A run that ended, by itself or by the person. */
export const hasEnded = (run: Pick<RunView, "status">): boolean =>
  run.status === "completed" || run.status === "failed";

export interface RunPage {
  rows: readonly RunView[];
  total: number;
}

/** The id of a run (a UUID of the backend). */
export const RUN_ID = /^[A-Za-z0-9-]{1,36}$/;
/** The name of an agent of the catalog. */
export const AGENT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
/** The longest answer to a question of a run (the backend takes 8000 characters). */
export const ANSWER_MAX = 8000;
/** The longest change a person may ask in an approval (the backend takes 1000 characters). */
export const CHANGES_MAX = 1000;
/** The runs the list shows. */
export const RUNS_PAGE = 50;
/** The default most characters of a text field when the agent says none. */
const TEXT_MAX = 2000;

/** The form of an agent, checked as the backend will: what is missing or wrong, by field. */
export type FieldProblem = "required" | "too_long" | "out_of_range" | "invalid";

/**
 * Reads the values the person wrote: trims the texts, turns the numbers into numbers and leaves out the empty optional
 * ones. [problems] says, by field, what the backend would refuse.
 */
export function readAgentForm(
  fields: readonly AgentFieldView[],
  values: Readonly<Record<string, string>>,
): { input: Record<string, string | number>; problems: Record<string, FieldProblem> } {
  const input: Record<string, string | number> = {};
  const problems: Record<string, FieldProblem> = {};
  for (const field of fields) {
    const raw = (values[field.name] ?? "").trim();
    if (raw === "") {
      if (field.required) problems[field.name] = "required";
      continue;
    }
    if (field.kind === "number") {
      const value = Number(raw);
      if (!Number.isFinite(value)) problems[field.name] = "invalid";
      else if (
        (field.min !== null && value < field.min) ||
        (field.max !== null && value > field.max)
      )
        problems[field.name] = "out_of_range";
      else input[field.name] = value;
      continue;
    }
    if (field.kind === "choice") {
      if (!(field.choices ?? []).includes(raw)) problems[field.name] = "invalid";
      else input[field.name] = raw;
      continue;
    }
    if (raw.length > (field.max ?? TEXT_MAX)) problems[field.name] = "too_long";
    else input[field.name] = raw;
  }
  return { input, problems };
}

/** The cap the person writes: a whole number from 1 to [max], or `null` (none) when the field is empty. */
export function readRunCap(text: string, max: number): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  if (!/^\d{1,9}$/.test(value)) return undefined;
  const cap = Number(value);
  return cap >= 1 && cap <= max ? cap : undefined;
}

/** The runs that wait for the person first (a decision is theirs), then the rest as they came (the newest first). */
export function waitingFirst(rows: readonly RunView[]): RunView[] {
  return [
    ...rows.filter((run) => run.status === "paused"),
    ...rows.filter((run) => run.status !== "paused"),
  ];
}

/** The steps with [step] in its place: a step that arrives twice (the stream opened again) is kept once. */
export function withStep(steps: readonly RunStepView[], step: RunStepView): RunStepView[] {
  return [...steps.filter((item) => item.index !== step.index), step].sort(
    (a, b) => a.index - b.index,
  );
}

/** The states of a step that still change (it works, waits for the person or paused). */
const OPEN_STEP: ReadonlySet<string> = new Set(["running", "awaiting_approval", "paused"]);

/**
 * The last step that will not change: the stream opened again asks only for the ones after it (`?after=`), so a step that
 * waited for an approval and then ran arrives again with its tools (`null`: every step).
 */
export function lastStep(steps: readonly RunStepView[]): number | null {
  if (steps.length === 0) return null;
  const open = steps.filter((step) => OPEN_STEP.has(step.status)).map((step) => step.index);
  if (open.length > 0) {
    const first = Math.min(...open);
    return first > 0 ? first - 1 : null;
  }
  return Math.max(...steps.map((step) => step.index));
}

/** How much of the cap a run used, from 0 to 1 (`null` without a cap). */
export function capShare(credits: number, cap: number | null): number | null {
  if (cap === null || cap <= 0) return null;
  return Math.min(1, Math.max(0, credits / cap));
}

/**
 * "Go on with N more" at the cap of a run: N is the cap it had (at least 1), or what its next step needs when that is more
 * (the new cap reaches `used + needed`), and the new cap never passes the highest one. `null` when it cannot grow.
 */
export function nextCap(
  used: number,
  cap: number,
  max: number,
  needed: number | null = null,
): { more: number; cap: number } | null {
  const base = Math.max(cap, used);
  const enough = needed === null ? 0 : used + needed - base;
  const target = Math.min(max, base + Math.max(1, cap, enough));
  return target > used ? { more: target - Math.max(cap, used), cap: target } : null;
}

/**
 * The pause at the cap of the run itself (`budget` with `run_cap`): its credits used, its cap and what its next step
 * needs (`null` when the backend does not say).
 */
export function runCapOf(
  pause: RunPause | null,
): { used: number; cap: number; needed: number | null } | null {
  if (pause === null || pause.reason !== "budget" || pause.detail.credits !== "run_cap")
    return null;
  const used = Number(pause.detail.used);
  const cap = Number(pause.detail.cap);
  const needed =
    typeof pause.detail.needed === "number" && pause.detail.needed > 0 ? pause.detail.needed : null;
  return Number.isFinite(used) && Number.isFinite(cap) ? { used, cap, needed } : null;
}

/** The call a run waits to make (an approval): the tool and its arguments, one line each (never its route: 3.1.27). */
export interface PendingCall {
  tool: string;
  lines: readonly { name: string; value: string }[];
  /**
   * What the AI read before it asked (3.2.6): `suspicious`, a text that tries to give it orders; `outside`, a text of other
   * people (the web, another service). `null`: nothing to warn about.
   */
  warning: "suspicious" | "outside" | null;
}

const shown = (value: unknown): string => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(shown).join(", ");
  return JSON.stringify(value);
};

/**
 * What a pause for an approval will do, read from its detail (`null` for any other pause). A value that is a code is
 * shown as the backend says a person reads it (`texts`: "Collaborator" for the role "CUSTOMER"), also when the model left
 * it out and the app uses its default.
 */
export function pendingCallOf(pause: RunPause | null): PendingCall | null {
  if (pause === null || pause.reason !== "approval" || typeof pause.detail.tool !== "string")
    return null;
  const args = pause.detail.arguments;
  const entries =
    typeof args === "object" && args !== null && !Array.isArray(args)
      ? Object.entries(args as Record<string, unknown>)
      : [];
  const texts = Object.entries(recordOf(pause.detail.texts)).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "",
  );
  const named = new Map(texts);
  const defaults = texts.filter(([name]) => !entries.some(([given]) => given === name));
  const { warning } = pause.detail;
  return {
    tool: pause.detail.tool,
    lines: [
      ...entries.map(([name, value]) => ({ name, value: named.get(name) ?? shown(value) })),
      ...defaults.map(([name, value]) => ({ name, value })),
    ],
    warning: warning === "suspicious" || warning === "outside" ? warning : null,
  };
}

/** The question a run asks the person (a pause `user`). */
export function questionOf(pause: RunPause | null): string | null {
  return pause !== null && pause.reason === "user" && typeof pause.detail.question === "string"
    ? pause.detail.question
    : null;
}

/** A run that may still change by itself (the screen follows it live). */
export const isOpen = (run: Pick<RunView, "status">): boolean =>
  run.status === "queued" || run.status === "running";

/** The title of a run: the one of its agent in the catalog, or null when the app no longer has it. */
export function titleOf(
  name: string,
  agents: readonly Pick<AgentView, "name" | "title">[],
): string | null {
  return agents.find((agent) => agent.name === name)?.title ?? null;
}

const recordOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const textOr = (value: unknown, fallback: string | null): string | null =>
  typeof value === "string" ? value : fallback;
const numberOr = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const PAUSES: readonly PauseReason[] = ["budget", "approval", "user", "limit", "stalled"];

/** A step as an event `step` of the stream brings it (the same shape as `GET /ai/runs/:id`), or `null` when broken. */
export function stepFromEvent(data: unknown): RunStepView | null {
  const wire = recordOf(data);
  if (typeof wire.index !== "number" || typeof wire.agent !== "string") return null;
  const tools = Array.isArray(wire.tool_calls) ? wire.tool_calls.map(recordOf) : [];
  return {
    index: wire.index,
    agent: wire.agent,
    kind: textOr(wire.kind, "agent") ?? "agent",
    status: textOr(wire.status, "ok") ?? "ok",
    summary: textOr(wire.summary, null),
    credits: numberOr(wire.credits, 0),
    tools: tools
      .filter((call) => typeof call.name === "string")
      .map((call) => ({ name: String(call.name), status: textOr(call.status, "ok") ?? "ok" })),
  };
}

/**
 * The run of an event `pause` or `done` (a run without its steps) over [current]: its state, pause, result and credits
 * change; the steps stay the ones seen. A broken event leaves [current] as it was.
 */
export function runFromEvent(data: unknown, current: RunView): RunView {
  const wire = recordOf(data);
  const status = (RUN_STATES as readonly string[]).includes(String(wire.status))
    ? (wire.status as RunState)
    : null;
  if (status === null || wire.id !== current.id) return current;
  const pause = recordOf(wire.pause);
  const reason = String(pause.reason) as PauseReason;
  return {
    ...current,
    status,
    pause:
      wire.pause !== null && PAUSES.includes(reason)
        ? { reason, message: textOr(pause.message, "") ?? "", detail: recordOf(pause.detail) }
        : null,
    isPartial: wire.is_partial === true,
    closeReason: textOr(wire.close_reason, null),
    cancelRequested: wire.cancel_requested === true,
    output: textOr(wire.output, null),
    outputPreview: textOr(wire.output_preview, null),
    error: textOr(recordOf(wire.error).message, null),
    stepsCount: numberOr(wire.steps_count, current.stepsCount),
    maxCredits: typeof wire.max_credits === "number" ? wire.max_credits : null,
    credits: numberOr(wire.credits, current.credits),
    finishedDate: textOr(wire.finished_date, null),
  };
}

/** 5b: the run an answer of the chat left waiting (a run without its steps), or `null` when there is none. */
export function runFromAnswer(data: unknown): RunView | null {
  const wire = recordOf(data);
  if (typeof wire.id !== "string" || typeof wire.name !== "string") return null;
  return runFromEvent(data, {
    id: wire.id,
    name: wire.name,
    conversationId: textOr(wire.conversation_id, null),
    status: "paused",
    pause: null,
    isPartial: false,
    closeReason: null,
    cancelRequested: false,
    output: null,
    outputPreview: null,
    error: null,
    stepsCount: 0,
    maxCredits: null,
    credits: 0,
    knowledge: null,
    createdDate: textOr(wire.created_date, "") ?? "",
    finishedDate: null,
    steps: [],
  });
}

/** The credits of a run while it works: the ones of its steps seen live, never fewer than the run said. */
export const liveCredits = (run: Pick<RunView, "credits">, steps: readonly RunStepView[]): number =>
  Math.max(
    run.credits,
    steps.reduce((sum, step) => sum + step.credits, 0),
  );
