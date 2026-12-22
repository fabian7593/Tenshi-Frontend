import type { TableSpec, TableState } from "@/lib/table";

/**
 * The prompts of the AI (backend module `prompts`): what each part of the AI is told to do, in numbered versions. A
 * draft is changed as often as needed; a published version never changes. One version answers everybody, and a test
 * gives another one to a part of the people. Pure; the backend checks everything again and decides.
 */

/** A key as the backend takes it: lowercase words split by dots ("support.reply"). */
export const PROMPT_KEY = /^[a-z][a-z0-9_]*(\.[a-z0-9_-]+){0,5}$/;
export const MAX_KEY = 150;
export const MAX_TEXT = 100_000;
export const MAX_NOTES = 2_000;
export const MAX_ABOUT = 2_000;
export const MAX_TEMPERATURE = 2;
/** A test never reaches everybody: that is publishing. */
export const MAX_SHARE = 99;

export const VERSION_STATES = ["draft", "published", "archived"] as const;
export type VersionState = (typeof VERSION_STATES)[number];

/** A test: the version on trial and its part of the people. `percent` null: the app chooses who, with a switch of its code. */
export interface PromptTest {
  version: number;
  percent: number | null;
}

export interface PromptRow {
  key: string;
  description: string | null;
  /** The version that answers; `null`: none was published yet. */
  active: number | null;
  /** The one that answered before: "go back" returns to it. */
  previous: number | null;
  test: PromptTest | null;
  changedAt: string;
}

/** A row of the list with the words a person reads. */
export interface PromptLine extends PromptRow {
  name: string;
  about: string;
}

export interface PromptVersion {
  version: number;
  state: VersionState;
  /** It came with the code of the app, not written here. */
  fromApp: boolean;
  text: string;
  /** The names of what the app fills in. */
  blanks: readonly string[];
  model: string | null;
  temperature: number | null;
  /** The fixed shape of the answer, as its JSON text; `null`: it answers freely. Only the developer writes it. */
  shape: string | null;
  notes: string | null;
  /** When it was published, or the last time the draft was saved. */
  at: string;
  /** Who wrote it and who published it; `null`: it came with the app, or the account has no name. */
  writtenBy: string | null;
  publishedBy: string | null;
}

export interface PromptDetail extends PromptRow {
  /** The newest first. */
  versions: readonly PromptVersion[];
}

/** What the person was seeing when they decided: a change made meanwhile by somebody else is never stepped on. */
export interface Seen {
  active: number | null;
  previous: number | null;
  test: number | null;
}
export const seenOf = (prompt: PromptRow): Seen => ({
  active: prompt.active,
  previous: prompt.previous,
  test: prompt.test?.version ?? null,
});
export const isStill = (prompt: PromptRow, seen: Seen): boolean => {
  const now = seenOf(prompt);
  return now.active === seen.active && now.previous === seen.previous && now.test === seen.test;
};

/** The prompts that come with Tenshi: the web has a name and an explanation for each one, in every language. */
export const KNOWN_PROMPTS: readonly string[] = [
  "ai.chat",
  "ai.chat.app",
  "ai.chat.blended",
  "ai.chat.grounded",
  "ai.chat.summary",
  "ai.agents.app_task",
  "ai.agents.meeting_summary",
  "ai.form.complete",
  "ai.memory.extract",
  "ai.report.query",
  "ai.rules.check",
  "ai.sample.drafter",
  "ai.sample.refiner",
  "ai.task_extractor",
  "customer_chat.answer",
  "evals.judge",
  "rag.answer",
];
export const isKnown = (key: string): boolean => KNOWN_PROMPTS.includes(key);

/**
 * The identifier made from the name a person writes ("Respuesta de atención" is `respuesta_de_atencion`): nobody has to
 * know its rules. "" when the name has no letter that fits (a name in Japanese): then it is written by hand.
 */
export function keyFromName(name: string): string {
  return name
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^[0-9_]+|_+$/g, "")
    .slice(0, MAX_KEY);
}

/** "support.first_reply" → "Support first reply": how a prompt of the project is read. */
export function readableKey(key: string): string {
  const words = key.replaceAll(/[._-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Texts = (key: string) => string;

/** The name and the explanation of a prompt; `t` reads `aiPrompts.known`. The messages take no dots in a key. */
export function promptWords(prompt: Pick<PromptRow, "key" | "description">, t: Texts) {
  const id = prompt.key.replaceAll(".", "_");
  return isKnown(prompt.key)
    ? { name: t(`${id}.name`), about: t(`${id}.about`) }
    : { name: readableKey(prompt.key), about: prompt.description ?? "" };
}

/** The list: the backend answers it whole and by key, so the search, the order and the pages are done here. */
export const PROMPTS_TABLE: TableSpec = {
  sorts: ["name", "changed"],
  filters: [],
  defaultSort: { sort: "changed", order: "desc" },
};

export function pageOfPrompts(
  lines: readonly PromptLine[],
  state: TableState,
  locale: string,
): { rows: PromptLine[]; total: number } {
  const wanted = state.q.toLocaleLowerCase(locale);
  const found = lines.filter((line) =>
    `${line.name}\n${line.about}\n${line.key}`.toLocaleLowerCase(locale).includes(wanted),
  );
  const byName = (a: PromptLine, b: PromptLine) => a.name.localeCompare(b.name, locale);
  const direction = state.order === "desc" ? -1 : 1;
  found.sort((a, b) =>
    state.sort === "changed"
      ? direction * (Date.parse(a.changedAt) - Date.parse(b.changedAt)) || byName(a, b)
      : direction * byName(a, b),
  );
  const start = (state.page - 1) * state.size;
  return { rows: found.slice(start, start + state.size), total: found.length };
}

export const versionOf = (
  prompt: PromptDetail,
  number: number | null | undefined,
): PromptVersion | undefined => prompt.versions.find((item) => item.version === number);

/** The version worth seeing first: the one on trial, else the newest draft, else the one that answers. */
export function firstLook(prompt: PromptDetail): PromptVersion | undefined {
  return (
    versionOf(prompt, prompt.test?.version) ??
    prompt.versions.find((item) => item.state === "draft") ??
    versionOf(prompt, prompt.active) ??
    prompt.versions[0]
  );
}

/**
 * What [version] is compared with at first: the one that answers now; the one that answers, with the one before it, or with
 * the newest of the others (back to the first one, what came after is in the history). `null`: it is the only one.
 */
export function comparedWith(prompt: PromptDetail, version: number): number | null {
  if (prompt.active !== null && prompt.active !== version) return prompt.active;
  const others = prompt.versions.filter((item) => item.version !== version);
  return (
    prompt.previous ?? (others.find((item) => item.version < version) ?? others[0])?.version ?? null
  );
}

/** The versions that may be tested: neither the one that answers nor one that was put away. */
export const testable = (prompt: PromptDetail): PromptVersion[] =>
  prompt.versions.filter((item) => item.state !== "archived" && item.version !== prompt.active);

/** The part of the people each version answers, in percent; `null`: the app chooses who sees the one on trial. */
export function sharesOf(prompt: PromptRow): { active: number | null; test: number | null } {
  if (prompt.test === null) return { active: 100, test: null };
  const { percent } = prompt.test;
  return { active: percent === null ? null : 100 - percent, test: percent };
}

/**
 * What [version] asks the app for that the version that answers does not. The code sends what the active one needs: with
 * a new blank nobody fills, the AI stops answering, so publishing warns about it.
 */
export function newBlanks(blanks: readonly string[], active: PromptVersion | undefined): string[] {
  if (active === undefined) return [];
  return blanks.filter((name) => !active.blanks.includes(name));
}

/** How long ago, in whole days of the calendar: both are "YYYY-MM-DD" in the zone of the app. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
