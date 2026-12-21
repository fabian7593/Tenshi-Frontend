/**
 * The views of the chat of the AI (phase 3, step 3) and the rules that need no network: reading the live answer
 * (Server-Sent Events), the conversations of today and of before, the citations inside an answer and the answer that
 * may be asked again. Pure; the DAL fills these views from the backend and the hook of the chat reads the live answer.
 */

import type { AnswerMemory } from "@/features/ai-memory";
import type { RunView } from "./agents-rules";
import type { UsedTask } from "./tasks-rules";
import { KNOWLEDGE_KINDS, type KnowledgeChoice, type KnowledgeKind } from "./knowledge-rules";

/** A source an answer cites as `[n]` (sources and attachments, module rag). */
export interface ChatCitation {
  n: number;
  title: string | null;
  source: string | null;
  /** The passage of the file the answer used; `null` of a file attached that the person may not open. */
  excerpt: string | null;
  /** A source the agency shares with this client workspace. */
  fromAgency: boolean;
  /** A file attached to this conversation, not one of the sources. */
  attachment: boolean;
  /** 4c: a result of the web; [url] is its page (always http or https). */
  web: boolean;
  url: string | null;
}

/** A file attached to one conversation (`/ai/conversations/:id/attachments`): only that conversation reads it. */
export interface ChatAttachment {
  id: number;
  name: string;
  status: "queued" | "indexing" | "indexed" | "failed";
  chars: number;
}

/** A question the sources had nothing about: shown with its way out, never stored by the backend. */
export interface MissedQuestion {
  message: string;
  /** Whether it searched the sources (else only the attachments of the conversation were read). */
  sources: boolean;
  /** 4c: what it was asked with, to ask it again with the general knowledge. */
  use: Partial<KnowledgeChoice>;
}

/** Whether an attachment may still change (the chat asks again until it is ready or failed). */
export const attachmentPending = (attachment: ChatAttachment) =>
  attachment.status === "queued" || attachment.status === "indexing";

/** 4c: the page of a citation of the web, only `http` or `https` (anything else is never a link). */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** 4c: what an answer used, from the backend (unknown kinds are left out). */
export const knowledgeOf = (value: unknown): KnowledgeKind[] =>
  Array.isArray(value) ? KNOWLEDGE_KINDS.filter((kind) => (value as unknown[]).includes(kind)) : [];

/**
 * 4c: an answer that searched the files with the general knowledge on and cites no file came from the model: the
 * screen says "Not in your files". 5b: not when it read the app, which the line of its tools says.
 */
export const notInFiles = (message: {
  knowledge: readonly KnowledgeKind[];
  citations: readonly ChatCitation[];
  tools?: readonly ToolUse[];
}) =>
  message.knowledge.includes("sources") &&
  message.knowledge.includes("general") &&
  !(message.tools ?? []).some((tool) => tool.status === "ok") &&
  !message.citations.some((citation) => !citation.web);

/** 5b: a tool of the app an answer used, with how it went (`ok`, `failed`, `rejected`; `running` while it works). */
export interface ToolUse {
  name: string;
  status: string;
}

/** 5b: the tools of the app an answer used, from the backend (a broken one is left out). */
export function toolsOf(value: unknown): ToolUse[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const { name, status } = item as Record<string, unknown>;
    return typeof name === "string"
      ? [{ name, status: typeof status === "string" ? status : "ok" }]
      : [];
  });
}

/** Step 6: what an answer shows besides its text: for now a chart, which keeps the query and never the data. */
export interface ChatCard {
  kind: "report";
  query: unknown;
}

/** Step 6: the cards of an answer, from the backend (a kind this version does not know is left out). */
export function cardsOf(value: unknown): ChatCard[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((item): ChatCard[] => {
    if (typeof item !== "object" || item === null) return [];
    const { kind, data } = item as Record<string, unknown>;
    if (kind !== "report" || typeof data !== "object" || data === null) return [];
    const query = (data as Record<string, unknown>).query;
    return typeof query === "object" && query !== null ? [{ kind, query }] : [];
  });
}

/** 5b: the tools of a live answer after the event `tool`: one that begins is added, one that ends changes its state. */
export function withTool(tools: readonly ToolUse[], tool: ToolUse): ToolUse[] {
  const at = tools.findLastIndex((item) => item.name === tool.name && item.status === "running");
  if (tool.status === "running" || at === -1) return [...tools, tool];
  return tools.map((item, index) => (index === at ? tool : item));
}

/** 5b: an answer that stopped before a change in the app: it waits for the person in a run. */
export const AWAITING_APPROVAL = "awaiting_approval";

/** The name a citation shows: the title of the file, else its name. */
export const citationName = (citation: ChatCitation) => citation.title ?? citation.source ?? "";

/** What the reader said of an answer. */
export interface ChatFeedback {
  useful: boolean;
  reason: string | null;
}

/** One message of a conversation. A question that was just sent has no id of the backend yet (`null`). */
/** What the model read (the question, the history sent with it and the instructions) and wrote for one answer. */
export interface ChatTokens {
  input: number;
  output: number;
}

export interface ChatMessage {
  id: number | null;
  role: "user" | "assistant";
  /**
   * message; stopped: the person stopped the answer and it is kept as it came; run (5b): a run of agents in the
   * conversation, as a change of the app that waits for an approval ([run] says how it is now); asking (3.1.27): a question
   * without its answer yet; note: what the chat says by itself (why a question of a person who left has no answer).
   */
  kind: "message" | "stopped" | "run" | "asking" | "note";
  content: string;
  /** The AI credits the answer was charged (0 for a question, or when nothing was charged). */
  credits: number;
  /** Why it cost that (3.1.16); null for a question, or when the backend did not say. */
  tokens: ChatTokens | null;
  citations: readonly ChatCitation[];
  feedback: ChatFeedback | null;
  /** 4c: what the answer used (empty for a question, or an answer from before). */
  knowledge: readonly KnowledgeKind[];
  /** 4c: the credits of its search of the web, part of [credits] (0 when none, or not known). */
  webCredits: number;
  /** 4d: the credits of the check of the rules, part of [credits] (0 when none, or not known). */
  rulesCredits: number;
  /** 4d: the answer is the message for out of bounds; question: not saved (stopped before the model). */
  outOfBounds: OutOfBounds | null;
  /** 5b: the tools of the app it used (empty when none). */
  tools: readonly ToolUse[];
  /** Step 6: the charts it asked the data for. */
  cards: readonly ChatCard[];
  /** 5b: it says that it did something in the app, and nothing was changed (the backend checks it). */
  unconfirmed: boolean;
  /** 5b: the run it belongs to (its card, or the answer that run left). */
  runId: string | null;
  /** 5b, only for a `run`: the run as it is now; `null` in a conversation of another person. */
  run: RunView | null;
  /** 5c: the task a question came from; `null` when the person wrote it. */
  task: UsedTask | null;
  /** Phase 4: what the memory kept or refused with this answer (live; after a reload, only what it kept). */
  memory?: AnswerMemory | null;
}

/** A message with only its text: what a question just sent, or a piece of an answer, has. */
export const plainMessage = (
  role: ChatMessage["role"],
  content: string,
  kind: ChatMessage["kind"] = "message",
): ChatMessage => ({
  id: null,
  role,
  kind,
  content,
  credits: 0,
  tokens: null,
  citations: [],
  feedback: null,
  knowledge: [],
  webCredits: 0,
  rulesCredits: 0,
  outOfBounds: null,
  tools: [],
  cards: [],
  unconfirmed: false,
  runId: null,
  run: null,
  task: null,
});

/** 4d: where the rules of the company stopped a question: before the model (not saved) or its answer after it. */
export type OutOfBounds = "question" | "answer";

/** One conversation of the list, without its messages. */
export interface ConversationRow {
  id: string;
  title: string;
  updatedAt: string;
  /** Its answer is being written now, whoever is looking (3.1.27). */
  answering: boolean;
  /** Other people of the company read it (only said of mine). */
  shared?: boolean;
}

/** A conversation with its messages. */
export interface ConversationView extends ConversationRow {
  /** A conversation of another person shared with me: it is read, not continued. */
  readOnly: boolean;
  /** The name of who shares it with me; `null` when it is mine, or the backend does not know it. */
  owner?: string | null;
  messages: readonly ChatMessage[];
  /** The summary of the older messages the model reads instead of them (4b); null while there is none. */
  summary: ChatSummary | null;
}

/** 4b: the summary of the older messages of a conversation ("Summarize and go on"). */
export interface ChatSummary {
  text: string;
  /** The last message it covers: the line goes after it. */
  untilMessageId: number;
  /** What the summaries of this conversation cost, all together. */
  credits: number;
}

/** 4b: how full the room of the model is for one conversation (GET /ai/conversations/:id/context). */
export interface ChatContext {
  /** The window of the model of the level, in tokens. */
  window: number;
  /** Kept for the answer. */
  reserved: number;
  /** What the conversation may fill: window - reserved. */
  room: number;
  used: number;
  percent: number;
  parts: { instructions: number; summary: number; messages: number };
  /** The messages a summary would take in now (0: nothing to summarize yet). */
  summarizable: number;
  /** The percent at which a question summarizes first. */
  summaryAt: number;
  autoSummary: boolean;
  /** About what summarizing now would cost. */
  summaryCredits: number;
}

/** 4b: a question that does not fit in the room of the model, even after a summary. */
export const CONTEXT_FULL = "context_full";

/** 4b: the context is near the point where the next question summarizes (or, without it, near full). */
export const contextNear = (context: ChatContext): boolean =>
  context.summarizable > 0 && context.percent >= context.summaryAt - 10;

/** 4b: the tone of the meter: calm, near the summary, past it. */
export function contextTone(context: ChatContext): "accent" | "warning" | "danger" {
  if (context.percent >= (context.autoSummary ? 100 : context.summaryAt)) return "danger";
  return context.percent >= context.summaryAt - 10 ? "warning" : "accent";
}

/**
 * 4b: where the line of the summary goes: after the last message it covers (by id). -1 when it covers none of the
 * messages shown (it goes first); null without a summary.
 */
export function summaryIndex(
  messages: readonly ChatMessage[],
  summary: ChatSummary | null,
): number | null {
  if (summary === null) return null;
  let found = -1;
  messages.forEach((message, index) => {
    if (message.id !== null && message.id <= summary.untilMessageId) found = index;
  });
  return found;
}

/** The answer of a call of the chat (the JSON answer, or the event `done` of a live one). */
export interface ChatAnswer {
  conversationId: string | null;
  messageId: number | null;
  answer: string;
  /** stop, length, no_sources (nothing was found in the sources)... */
  finishReason: string;
  credits: number;
  tokens: ChatTokens | null;
  citations: readonly ChatCitation[];
  /** 4b: the older messages were summarized before this answer. */
  summarized: boolean;
  /** 4c: what the answer used and the credits of its search of the web. */
  knowledge: readonly KnowledgeKind[];
  webCredits: number;
  /** 4d: the credits of the check of the rules, and where they stopped the question (null: they did not). */
  rulesCredits: number;
  outOfBounds: OutOfBounds | null;
  /** 5b: the tools of the app it used, and the run that waits when it wants to change something. */
  tools: readonly ToolUse[];
  /** Step 6: the charts it asked the data for. */
  cards: readonly ChatCard[];
  run: RunView | null;
  /** 5b: it says that it did something in the app, and nothing was changed. */
  unconfirmed: boolean;
  /** Phase 4: what the memory kept or refused (null when the memory is off for everybody). */
  memory?: AnswerMemory | null;
}

/** One event of a live answer. */
export interface SseEvent {
  event: string;
  data: string;
}

/** The ids of a conversation the web passes to the backend (a UUID of the backend). */
export const CONVERSATION_ID = /^[A-Za-z0-9-]{1,36}$/;

/** The longest question the web sends; the backend checks its own limit again. */
export const MESSAGE_MAX = 32_000;

/**
 * Reads the complete events of [buffer] (`event:` and `data:` lines, an empty line ends one) and gives back what is left
 * for the next piece: an event may arrive cut in two pieces of the network. Comments (`:`) and unknown fields are ignored.
 */
export function readSse(buffer: string): { events: SseEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n?/g, "\n");
  const blocks = normalized.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: SseEvent[] = [];
  for (const block of blocks) {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith(":") || line === "") continue;
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") event = value;
      else if (field === "data") data.push(value);
    }
    if (data.length > 0) events.push({ event, data: data.join("\n") });
  }
  return { events, rest };
}

/** A piece of a line of an answer: text, or the number of a source it cites (`[1]`). */
export type CitedPiece = { text: string } | { cite: number };

/**
 * Splits [text] into its text and the citations `[n]` of sources it really has. A `[7]` without source 7 is text, unless
 * the answer read numbered sources ([numbered]): then a marker after a space that points to no source (`[7]`, `[1-4]`,
 * `[1, 2]`) is left out, with its space, as the big chats do.
 */
export function withCitations(
  text: string,
  sources: readonly number[],
  numbered = false,
): CitedPiece[] {
  const pieces: CitedPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(/(\s?)\[(\d{1,3}(?:\s*[-–,]\s*\d{1,3})*)\]/g)) {
    const space = match[1] ?? "";
    const n = /^\d+$/.test(match[2] ?? "") ? Number(match[2]) : null;
    const end = match.index + match[0].length;
    if (n !== null && sources.includes(n)) {
      if (match.index + space.length > last)
        pieces.push({ text: text.slice(last, match.index + space.length) });
      pieces.push({ cite: n });
      last = end;
    } else if (numbered && (space !== "" || match.index === 0)) {
      if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
      last = end;
    }
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

/**
 * The answer "Another answer" may replace: the last message, when it is an answer of the AI (also a stopped one) that
 * follows a question. `null` otherwise (nothing asked yet, a conversation that is only read, or an answer that came from
 * a run: what it did in the app is done, so it is not asked again).
 */
export function lastAnswerIndex(messages: readonly ChatMessage[]): number | null {
  const index = messages.length - 1;
  const answer = messages[index];
  const question = messages[index - 1];
  if (answer?.role !== "assistant" || answer.runId !== null || question?.role !== "user")
    return null;
  if (answer.kind === "note") return null;
  return index;
}

/** A short title for a new conversation, as the backend makes it: the beginning of its first question. */
export function titleOf(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 200);
}

/** The tokens of an answer as the backend sends them (`usage`), or null when there are none. */
export function tokensOf(
  usage: { input_tokens?: unknown; output_tokens?: unknown } | null | undefined,
): ChatTokens | null {
  const count = (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0;
  const input = count(usage?.input_tokens);
  const output = count(usage?.output_tokens);
  return input === 0 && output === 0 ? null : { input, output };
}

/** The least a live answer moves in one frame (about 60 a second), and the frames it takes to catch up with what came. */
export const REVEAL_MIN_CHARS = 2;
export const REVEAL_CATCH_UP_FRAMES = 20;
/** How far it looks for the end of a word before cutting one. */
const WORD_REACH = 12;

/**
 * How much of a live answer to show in the next frame. The text comes in pieces of several words; shown at an even pace it
 * reads like writing instead of jumps. It moves at least REVEAL_MIN_CHARS a frame, catches up with what came within about
 * REVEAL_CATCH_UP_FRAMES frames (a third of a second), so it never falls far behind, and stops at the end of a word.
 */
export function revealStep(shown: number, received: string): number {
  const backlog = received.length - shown;
  if (backlog <= 0) return received.length;
  const next = Math.min(
    received.length,
    shown + Math.max(REVEAL_MIN_CHARS, Math.ceil(backlog / REVEAL_CATCH_UP_FRAMES)),
  );
  for (let at = next; at < Math.min(received.length, next + WORD_REACH); at++) {
    if (/\s/.test(received.charAt(at))) return at;
  }
  return next;
}
