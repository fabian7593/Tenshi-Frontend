/** The search by meaning of Ctrl+K: what is looked for, when, and what a row says. Pure: the browser and the server use it. */

/** The most the backend reads of a question (`q`). */
export const QUESTION_MAX = 300;
/** How many rows of each kind: the palette is for going somewhere, not for reading a list. */
export const ROWS = 5;
/** The wait after the last letter before asking the server, as the big palettes do. */
export const WAIT_MS = 350;

export interface FoundSource {
  id: number;
  name: string;
  /** The line of the file that is about the question. */
  text: string;
}

export interface FoundConversation {
  id: string;
  title: string;
  text: string;
  /** Who shares it with me; `null` when it is mine. */
  sharedBy: string | null;
}

export interface Found {
  sources: readonly FoundSource[];
  conversations: readonly FoundConversation[];
}

/** What this person finds in Ctrl+K, read once when it is opened. */
export interface SearchSetup {
  /** The chat is on and the person may ask. */
  ask: boolean;
  search: "on" | "off" | "not_in_plan";
  /** It finds by meaning; `false`: only by the words, where the search by meaning is not set up. */
  byMeaning: boolean;
  /** The chat reads the sources of the company. */
  sources: boolean;
  /** `free`: nothing is charged here; `paid`: it costs, and nobody knows yet how much; or what one usually costs. */
  cost: "free" | "paid" | number;
}

/** What is asked: one line, without the blanks around it. */
export const questionOf = (written: string): string =>
  written.replace(/\s+/g, " ").trim().slice(0, QUESTION_MAX);

/** A word of Chinese or Japanese is often two characters; in the other languages two letters say nothing yet. */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
export const isQuestion = (question: string): boolean =>
  question.length >= (DENSE.test(question) ? 2 : 3);

/** A piece of a file or of a message in one line of plain text: no marks of Markdown, no lines. */
export const plainLine = (text: string): string =>
  text
    .replace(/[*_`~#>|]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** What a question of the chat usually costs: the one in the middle of the latest, so a long one does not change it. */
export function usualCost(
  calls: readonly { purpose: string; credits: number; ok: boolean }[],
): number | null {
  const costs = calls
    .filter((call) => call.ok && call.purpose === "chat" && call.credits > 0)
    .map((call) => call.credits)
    .sort((a, b) => a - b);
  return costs[Math.floor(costs.length / 2)] ?? null;
}

export const countOf = (found: Found): number => found.sources.length + found.conversations.length;
