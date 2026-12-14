/**
 * The views of the chat of the AI (phase 3, step 3) and the rules that need no network: reading the live answer
 * (Server-Sent Events), the conversations of today and of before, the citations inside an answer and the answer that
 * may be asked again. Pure; the DAL fills these views from the backend and the hook of the chat reads the live answer.
 */

/** A source an answer cites as `[n]` (sources and attachments, module rag). */
export interface ChatCitation {
  n: number;
  title: string | null;
  source: string | null;
  /** The passage of the file the answer used. */
  excerpt: string | null;
  /** A source the agency shares with this client workspace. */
  fromAgency: boolean;
  /** A file attached to this conversation, not one of the sources. */
  attachment: boolean;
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
  /** Whether it was asked with the sources (else only the attachments of the conversation were read). */
  sources: boolean;
}

/** Where this device remembers whether the chat asks with the sources (the choice of the person, not of the company). */
export const SOURCES_CHOICE_KEY = "tenshi.ai.chat.sources";

/** Whether an attachment may still change (the chat asks again until it is ready or failed). */
export const attachmentPending = (attachment: ChatAttachment) =>
  attachment.status === "queued" || attachment.status === "indexing";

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
  /** message, or stopped: the person stopped the answer and it is kept as it came. */
  kind: "message" | "stopped";
  content: string;
  /** The AI credits the answer was charged (0 for a question, or when nothing was charged). */
  credits: number;
  /** Why it cost that (3.1.16); null for a question, or when the backend did not say. */
  tokens: ChatTokens | null;
  citations: readonly ChatCitation[];
  feedback: ChatFeedback | null;
}

/** One conversation of the list, without its messages. */
export interface ConversationRow {
  id: string;
  title: string;
  updatedAt: string;
}

/** A conversation with its messages. */
export interface ConversationView extends ConversationRow {
  /** A conversation of another person shared with me (step 5): it is read, not continued. */
  readOnly: boolean;
  messages: readonly ChatMessage[];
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

/** The conversations used today (in the time of the person) and the ones of before, each list as it came. */
export function byDay(
  rows: readonly ConversationRow[],
  now: Date,
): { today: ConversationRow[]; earlier: ConversationRow[] } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today: ConversationRow[] = [];
  const earlier: ConversationRow[] = [];
  for (const row of rows) {
    const time = Date.parse(row.updatedAt);
    (Number.isNaN(time) || time < start.getTime() ? earlier : today).push(row);
  }
  return { today, earlier };
}

/** A piece of a line of an answer: text, or the number of a source it cites (`[1]`). */
export type CitedPiece = { text: string } | { cite: number };

/** Splits [text] into its text and the citations `[n]` of sources it really has (a `[7]` without source 7 is text). */
export function withCitations(text: string, sources: readonly number[]): CitedPiece[] {
  const pieces: CitedPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(/\[(\d{1,3})\]/g)) {
    const n = Number(match[1]);
    if (!sources.includes(n)) continue;
    if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
    pieces.push({ cite: n });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

/**
 * The answer "Another answer" may replace: the last message, when it is an answer of the AI (also a stopped one) that
 * follows a question. `null` otherwise (nothing asked yet, or a conversation that is only read).
 */
export function lastAnswerIndex(messages: readonly ChatMessage[]): number | null {
  const index = messages.length - 1;
  const answer = messages[index];
  const question = messages[index - 1];
  if (answer?.role !== "assistant" || question?.role !== "user") return null;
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
