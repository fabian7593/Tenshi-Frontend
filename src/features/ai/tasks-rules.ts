/**
 * Step 5c, the tasks in cards (d33): a saved request with a title and one line, used with one click in the chat. What
 * changes each time goes between brackets in its text ("Write an email to [customer]"), and each blank is asked when the
 * task is used. Pure; the blanks are read exactly as the backend does (tenshi/ai/tasks/TaskText.ts), which decides.
 */

import { KNOWLEDGE_KINDS, type KnowledgeChoice } from "./knowledge-rules";

/** Whose a task is: mine, of the company, of its agency (read only here) or of the app, in the order they are shown. */
export const TASK_ORIGINS = ["mine", "company", "agency", "app"] as const;
export type TaskOrigin = (typeof TASK_ORIGINS)[number];

export const TASK_FIELD_KINDS = ["text", "long_text", "email", "choice"] as const;
export type TaskFieldKind = (typeof TASK_FIELD_KINDS)[number];

/** A blank of a task. */
export interface TaskField {
  name: string;
  label: string;
  placeholder: string | null;
  kind: TaskFieldKind;
  max: number;
  choices: readonly { value: string; label: string }[] | null;
}

/** A task this person may use. */
export interface TaskView {
  id: string;
  origin: TaskOrigin;
  title: string;
  description: string;
  text: string;
  fields: readonly TaskField[];
  /** What it answers with, whatever is on in the chat (null: what is on). */
  uses: Partial<KnowledgeChoice> | null;
  /** Only for who writes the ones of the company: the roles that see it (null: everybody). */
  roles: readonly string[] | null;
  /** Only for an agency that writes it: its client workspaces use it too. */
  sharedWithClients: boolean;
  canEdit: boolean;
  /** Why it cannot be used now (something it counts on is off here); null: it can. */
  unavailable: string | null;
}

/** `GET /ai/tasks`: the tasks of this person, and what they may write. */
export interface TasksView {
  tasks: readonly TaskView[];
  /** Writes the ones of the company (`ai.tasks`). */
  canManage: boolean;
  /** An agency: shares the ones of the company with its client workspaces. */
  canShare: boolean;
  /** The roles a task of the company may be for. */
  roles: readonly { code: string; name: string }[];
  limits: { title: number; description: number; text: number; blanks: number };
}

/** What a person writes of a task. `person`: mine; `space`: of the company. */
export interface TaskDraft {
  scope: "person" | "space";
  title: string;
  description: string;
  text: string;
  uses: Partial<KnowledgeChoice> | null;
  roles: string[] | null;
  sharedWithClients: boolean | null;
}

/** The task a question of a conversation came from: its title and the values written. */
export interface UsedTask {
  title: string;
  values: readonly { label: string; value: string }[];
}

/** The id of a task: a number (a written one) or the name of one of the app. */
export const TASK_ID = /^(?:[1-9]\d{0,19}|[a-z][a-z0-9-]{0,59})$/;

/** The reason of a refusal of the chat: the task counts on something that is off here now. */
export const TASK_UNAVAILABLE = "task_unavailable";

/** The most cards an empty chat shows; the rest is in "See all". */
export const START_CARDS = 6;

/** The longest name of a blank. */
const MAX_BLANK_CHARS = 60;
/** How much of a value the conversation shows. */
const SHOWN_VALUE_CHARS = 120;
const TITLE_CHARS = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLANK = new RegExp(`\\[([^\\[\\]\\n]{1,${String(MAX_BLANK_CHARS)}})\\](?!\\()`, "g");

/** Not a blank: a number (a citation), the mark of a list ("[x]") and an empty one. */
const isBlank = (name: string) => name !== "" && !/^\d+$/.test(name) && name.toLowerCase() !== "x";
const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** The blanks of a text, in their order and without repeats, as the first one was written. */
export function blanksOf(text: string): string[] {
  const found = new Map<string, string>();
  for (const match of text.matchAll(BLANK)) {
    const name = (match[1] ?? "").trim().replace(/\s+/g, " ");
    if (isBlank(name) && !found.has(keyOf(name))) found.set(keyOf(name), name);
  }
  return [...found.values()];
}

/** The text with each blank replaced by its value; one without a value stays as it is. */
export function fillBlanks(text: string, values: Readonly<Record<string, string>>): string {
  const byKey = new Map(Object.entries(values).map(([name, value]) => [keyOf(name), value]));
  return text.replace(BLANK, (whole, raw: string) =>
    isBlank(raw.trim()) ? (byKey.get(keyOf(raw)) ?? whole) : whole,
  );
}

export type TaskProblem = "required" | "too_long" | "email" | "choice";

/** The values of the blanks as they are sent, and what is wrong with each one (every blank is needed). */
export function readTaskValues(
  fields: readonly TaskField[],
  values: Readonly<Record<string, string>>,
): { values: Record<string, string>; problems: Record<string, TaskProblem> } {
  const read: Record<string, string> = {};
  const problems: Record<string, TaskProblem> = {};
  for (const field of fields) {
    const value = (values[field.name] ?? "").replace(/\r\n/g, "\n").trim();
    if (value === "") problems[field.name] = "required";
    else if (value.length > field.max) problems[field.name] = "too_long";
    else if (field.kind === "email" && !EMAIL.test(value)) problems[field.name] = "email";
    else if (field.kind === "choice" && !field.choices?.some((choice) => choice.value === value))
      problems[field.name] = "choice";
    else read[field.name] = value;
  }
  return { values: read, problems };
}

/** What the conversation shows of a task just used, as the backend keeps it. */
export function usedTask(task: TaskView, values: Readonly<Record<string, string>>): UsedTask {
  return {
    title: task.title,
    values: task.fields.map((field) => {
      const value = values[field.name] ?? "";
      const shown = field.choices?.find((choice) => choice.value === value)?.label ?? value;
      return {
        label: field.label,
        value: shown.length > SHOWN_VALUE_CHARS ? `${shown.slice(0, SHOWN_VALUE_CHARS)}…` : shown,
      };
    }),
  };
}

/** The title of a new conversation that began with a task: "Invite a person: ana@example.com, Member". */
export function taskTitle(task: UsedTask): string {
  const values = task.values.map((item) => item.value).join(", ");
  const title = values === "" ? task.title : `${task.title}: ${values}`;
  return title.replace(/\s+/g, " ").trim().slice(0, TITLE_CHARS);
}

/** The cards of an empty chat: the ones that work now, mine first (the order of the backend). */
export const startCards = (tasks: readonly TaskView[]): TaskView[] =>
  tasks.filter((task) => task.unavailable === null).slice(0, START_CARDS);

/** The tasks by whose they are, in the order of the page; the groups without tasks are left out. */
export const tasksByOrigin = (
  tasks: readonly TaskView[],
): { origin: TaskOrigin; tasks: TaskView[] }[] =>
  TASK_ORIGINS.map((origin) => ({
    origin,
    tasks: tasks.filter((task) => task.origin === origin),
  })).filter((group) => group.tasks.length > 0);

/** Why a task cannot be used, as one of the texts of the screen. */
export function unavailableText(reason: string): "off" | "model" | "missing" {
  if (reason === "off") return "off";
  return reason === "model_not_fit" || reason === "model_examining" ? "model" : "missing";
}

export type DraftProblem = "title" | "text" | "blanks" | "uses" | "roles";

/** What is wrong with a task before saving it (empty: it can be saved). */
export function draftProblems(draft: TaskDraft, limits: TasksView["limits"]): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (draft.title.trim() === "") problems.push("title");
  if (draft.text.trim() === "") problems.push("text");
  if (blanksOf(draft.text).length > limits.blanks) problems.push("blanks");
  if (draft.uses !== null && !KNOWLEDGE_KINDS.some((kind) => draft.uses?.[kind] === true))
    problems.push("uses");
  if (draft.roles?.length === 0) problems.push("roles");
  return problems;
}

/** A task as the editor opens it: an empty one, with a text of the chat, or one that is there. */
export function draftOf(task: TaskView | null, text = ""): TaskDraft {
  if (task === null)
    return {
      scope: "person",
      title: "",
      description: "",
      text,
      uses: null,
      roles: null,
      sharedWithClients: null,
    };
  return {
    scope: task.origin === "company" ? "space" : "person",
    title: task.title,
    description: task.description,
    text: task.text,
    uses: task.uses,
    roles: task.roles === null ? null : [...task.roles],
    sharedWithClients: task.origin === "company" ? task.sharedWithClients : null,
  };
}
