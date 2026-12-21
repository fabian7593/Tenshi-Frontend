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

/** A job of the system has no title of its own: its type, in words ("webhook.deliver" is "Webhook deliver"). */
export function typeTitle(type: string): string {
  const words = type.replace(/[._-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
