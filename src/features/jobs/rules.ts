/*
  The tasks in words (spec 130, d7): the five states a person reads, the color of each, and which tasks the super admin
  may retry or cancel. Without the browser or the backend so they can be tested.
*/

export const TASK_STATES = ["waiting", "working", "done", "failed", "canceled"] as const;
export type TaskState = (typeof TASK_STATES)[number];

/** The filters of the lists: every task, or one state. */
export const FILTERS = ["all", "waiting", "working", "done", "failed"] as const;
export type TaskFilter = (typeof FILTERS)[number];

/** The filter of the address (`?state=`), "all" when it says nothing known. */
export function filterOf(raw: string | string[] | undefined): TaskFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return FILTERS.find((filter) => filter === value) ?? "all";
}

/** The page of the address (`?page=`), 1 when it says nothing usable. */
export function pageOf(raw: string | string[] | undefined): number {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isSafeInteger(value) && value >= 1 && value <= 10_000 ? value : 1;
}

/** A state the web does not know is read as "waiting" (it is not finished). */
export function stateOf(raw: string | null | undefined): TaskState {
  return TASK_STATES.find((state) => state === raw) ?? "waiting";
}

export const TONES: Record<TaskState, "neutral" | "accent" | "success" | "danger"> = {
  waiting: "neutral",
  working: "accent",
  done: "success",
  failed: "danger",
  canceled: "neutral",
};

/** Something is still going on: the page asks again in a moment. */
export const isActive = (states: readonly TaskState[]): boolean =>
  states.some((state) => state === "waiting" || state === "working");

/** The queue may run it again: every attempt failed ("dead"), or it is waiting to try again ("failed"). */
export const canRetry = (status: string): boolean => status === "dead" || status === "failed";

/** It has not run yet: pending, or waiting to try again. */
export const canCancel = (status: string): boolean => status === "pending" || status === "failed";

/** The kinds the web has a word for; any other is "a task". */
export const KINDS = ["import", "export", "report", "task"] as const;
export type TaskKind = (typeof KINDS)[number];
export const kindOf = (raw: string | null | undefined): TaskKind =>
  KINDS.find((kind) => kind === raw) ?? "task";

/** The work the app does by itself, by its key in the messages (`jobs.type.*`): the type with "_" for its dots. */
const KNOWN_TYPES = [
  "email_send",
  "email_announcement",
  "webhook_deliver",
  "ai_run",
  "ai_exam",
  "ai_index_messages",
  "ai_memory_extract",
  "rag_ingest",
  "schedule_run",
  "embeddings_reindex",
  "tenshi_text_extract",
  "billing_charge_renewal",
  "payments_process_event",
  "uploads_checksum",
  "event_credits_period_grant",
] as const;
export function knownType(type: string): (typeof KNOWN_TYPES)[number] | null {
  const key = type.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  return KNOWN_TYPES.find((known) => known === key) ?? null;
}

/** A job of the project has no title of its own: its type, in words ("webhook.deliver" is "Webhook deliver"). */
export function typeTitle(type: string): string {
  const words = type.replace(/[._-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
