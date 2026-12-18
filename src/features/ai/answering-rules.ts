import type { ChatMessage, ConversationRow, ConversationView } from "./chat-rules";

/**
 * The question a conversation is answering now (3.1.27). The backend keeps it from the moment it is asked, and goes on
 * writing its answer when the person leaves: the conversation says `answering` until the answer is saved. The same
 * question is not asked twice: the backend refuses it (409) and says which conversation answers it.
 */

/** The same question of this person is being answered in another conversation. */
export const SAME_QUESTION = "same_question";
/** This conversation is still answering the question before. */
export const STILL_ANSWERING = "still_answering";

/**
 * The id of a new conversation, made here so the list shows it before the answer. `randomUUID` exists only in a secure
 * page (https or localhost): without it the same number is made by hand.
 */
export function newConversationId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** The row of a conversation that was just used: the first of the list, with the title it had (and who reads it). */
export function touched(
  rows: readonly ConversationRow[],
  id: string,
  answering: boolean,
  title = "",
): ConversationRow[] {
  const found = rows.find((row) => row.id === id);
  const row = {
    ...found,
    id,
    title: found?.title ?? title,
    updatedAt: new Date().toISOString(),
    answering,
  };
  return [row, ...rows.filter((item) => item.id !== id)];
}

/** The [fresh] list of the backend, with the conversations of [shown] that answer now and were not in it yet. */
export function withAnswering(
  fresh: readonly ConversationRow[],
  shown: readonly ConversationRow[],
): ConversationRow[] {
  const missing = shown.filter((row) => row.answering && !fresh.some((item) => item.id === row.id));
  return [...missing, ...fresh];
}

/** Whether the backend kept the question [text] (the last one of the conversation). */
export function keptQuestion(conversation: ConversationView, text: string): boolean {
  const last = conversation.messages.findLast((message) => message.role === "user");
  return last?.content.trim() === text.trim();
}

/** The question nobody answers any more (the server stopped in the middle): it may be asked again. */
export function unanswered(messages: readonly ChatMessage[], busy: boolean): ChatMessage | null {
  const last = messages.at(-1);
  if (busy || last === undefined) return null;
  if (last.kind === "asking") return last;
  const before = messages.at(-2);
  return last.kind === "note" && before?.role === "user" ? before : null;
}
