/**
 * Phase 4 (spec 130, 5.9): the memory across conversations, as the web shows it. The memory is text the backend keeps
 * in its own table and adds to the instructions of each question, so it works the same with any model. It is of one
 * person in one company: nobody else sees it, not even who manages the company.
 */

export const MEMORY_HREF = "/account/memory";
/** Whoever holds it sees and changes their own memory (the backend gives it to the members and the owner). */
export const MEMORY_PERMISSION = "ai.memory";
/** Who may turn the memory on or off for the whole company: the one who decides what the AI may use. */
export const COMPANY_MEMORY_PERMISSION = "ai.knowledge";
/** The id of a conversation of the chat (a UUID of the backend, or the one the chat made for a new one). */
export const CONVERSATION = /^[A-Za-z0-9-]{1,36}$/;

export const MEMORY_MODES = ["explicit", "automatic"] as const;
export type MemoryMode = (typeof MEMORY_MODES)[number];

/** asked: the person asked for it; automatic: the AI proposed it after an answer; edited: changed by hand. */
export const MEMORY_SOURCES = ["asked", "automatic", "edited"] as const;
export type MemorySource = (typeof MEMORY_SOURCES)[number];

/** Why the backend did not keep something (the reason of its refusal, or of the answer of the chat). */
export const MEMORY_REFUSALS = [
  "sensitive",
  "rules",
  "instructions",
  "too_long",
  "full",
  "off",
  "company_off",
  "private",
  "not_allowed",
] as const;
export type MemoryRefusal = (typeof MEMORY_REFUSALS)[number];

export interface MemoryItem {
  id: number;
  text: string;
  source: MemorySource;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryLimits {
  maxItems: number;
  maxChars: number;
}

export interface CompanyMemory {
  mode: MemoryMode;
  enabled: boolean;
  canEdit: boolean;
}

/** `GET /ai/memory`: what the AI remembers about me here, the switches and the limits. */
export interface MemoryView {
  mode: MemoryMode;
  /** It works for me now: I turned it on and the company allows it. */
  active: boolean;
  person: boolean;
  /** null without companies. */
  company: { enabled: boolean; canEdit: boolean } | null;
  /** Whether the chat asked about does not use the memory (null when no chat was asked about). */
  chatPrivate: boolean | null;
  limits: MemoryLimits;
  items: readonly MemoryItem[];
}

/** What an answer of the chat says about the memory (the `memory` of the answer). */
export interface AnswerMemory {
  /** The memory went with the question. */
  active: boolean;
  /** What it kept from this question or answer. */
  saved: readonly { id: number; text: string }[];
  /** The person asked to keep something and it was not kept. */
  refused: MemoryRefusal | null;
  /** What they asked to keep, when their own switch is off: the chat offers to turn it on and keep it. */
  asked: string | null;
  /** The answer is the confirmation of the memory (no model wrote it): the line under it does not repeat it. */
  only: boolean;
  /** It was already there before this answer: there is nothing to undo. */
  known: boolean;
  /** What it kept with this answer and is not there any more (undone, or deleted later). */
  forgotten: string | null;
  /** The automatic mode still looks at the answer: the chat asks again until it is done. */
  pending: boolean;
  /** What the automatic mode cost (0 when it did not run). */
  credits: number;
}

/** What the chat needs to know about the memory of the person (null when the memory does not exist here). */
export interface ChatMemorySettings {
  mode: MemoryMode;
  active: boolean;
  maxChars: number;
  /** The conversation the page opened, and whether it is private. */
  conversationId: string | null;
  chatPrivate: boolean;
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const isRefusal = (value: unknown): value is MemoryRefusal =>
  typeof value === "string" && (MEMORY_REFUSALS as readonly string[]).includes(value);

const savedOf = (value: unknown): { id: number; text: string }[] =>
  (Array.isArray(value) ? value : [])
    .map(record)
    .flatMap((item) =>
      typeof item.id === "number" && Number.isSafeInteger(item.id) && typeof item.text === "string"
        ? [{ id: item.id, text: item.text }]
        : [],
    );

/** What the backend stores with an answer about the memory: a card of the kind "memory" (`cards`). */
interface MemoryCard {
  id: number | null;
  text: string | null;
  known: boolean;
  refused: MemoryRefusal | null;
  only: boolean;
}

function memoryCardOf(cards: unknown): MemoryCard | null {
  const card = (Array.isArray(cards) ? cards : []).map(record).find((one) => one.kind === "memory");
  if (card === undefined) return null;
  const data = record(card.data);
  return {
    id: typeof data.id === "number" && Number.isSafeInteger(data.id) ? data.id : null,
    text: typeof data.text === "string" ? data.text : null,
    known: data.known === true,
    refused: isRefusal(data.refused) ? data.refused : null,
    only: data.only === true,
  };
}

const NOTHING: AnswerMemory = {
  active: false,
  saved: [],
  refused: null,
  asked: null,
  only: false,
  known: false,
  forgotten: null,
  pending: false,
  credits: 0,
};

/**
 * What an answer of a conversation opened again says of the memory: its card, and what the memory still keeps of it
 * ([kept]). null when it says nothing.
 */
export function storedMemoryOf(
  cards: unknown,
  kept: readonly { id: number; text: string }[],
): AnswerMemory | null {
  const card = memoryCardOf(cards);
  if (card === null)
    return kept.length === 0 ? null : { ...NOTHING, active: true, saved: [...kept] };
  const gone = card.id !== null && !card.known && !kept.some((item) => item.id === card.id);
  // Refused and kept now: the person turned the memory on from this answer
  const refused = kept.length > 0 ? null : card.refused;
  return {
    ...NOTHING,
    active: true,
    saved: [...kept],
    refused,
    asked: refused === "off" ? card.text : null,
    only: card.only && card.refused === refused,
    known: card.known,
    forgotten: gone ? card.text : null,
  };
}

/** The `memory` of an answer of the chat with its [cards]; null when it has none (the memory is off for everybody). */
export function answerMemoryOf(value: unknown, cards: unknown = null): AnswerMemory | null {
  const card = memoryCardOf(cards);
  if (typeof value !== "object" || value === null)
    return card === null ? null : { ...NOTHING, only: card.only };
  const data = record(value);
  return {
    ...NOTHING,
    active: data.active === true,
    saved: savedOf(data.saved),
    refused: isRefusal(data.refused) ? data.refused : null,
    asked: typeof data.asked === "string" ? data.asked : null,
    only: card?.only ?? false,
    known: card?.known ?? false,
    pending: data.pending === true,
    credits:
      typeof data.credits === "number" && Number.isSafeInteger(data.credits) && data.credits > 0
        ? data.credits
        : 0,
  };
}

/** What the answer of the memory adds to the chat: something kept, forgotten, refused or on its way. */
export const saysSomething = (memory: AnswerMemory | null | undefined): memory is AnswerMemory =>
  memory !== null &&
  memory !== undefined &&
  (memory.saved.length > 0 ||
    memory.forgotten !== null ||
    memory.refused !== null ||
    memory.pending);

/** The reason of a refusal of the backend as one of ours (`memory_off` is "off"); null for any other. */
export function refusalOf(reason: string | undefined): MemoryRefusal | null {
  if (reason === "memory_off") return "off";
  return isRefusal(reason) ? reason : null;
}

export const isFull = (view: MemoryView): boolean => view.items.length >= view.limits.maxItems;

/**
 * "Remember this" starts from the text of a message, cut to what fits: at the last space before the limit when there is
 * one in its second half, so a word is not cut in two.
 */
export function draftOf(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max / 2 ? cut.slice(0, space) : cut).trim();
}

/** What the person typed, ready to send: trimmed, and the reason it cannot be sent (null when it can). */
export function textProblem(text: string, max: number): "required" | "too_long" | null {
  const clean = text.trim();
  if (clean === "") return "required";
  return clean.length > max ? "too_long" : null;
}
