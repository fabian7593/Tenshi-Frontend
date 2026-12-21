import type { ErrorView } from "@/lib/api-error";
import {
  AWAITING_APPROVAL,
  plainMessage,
  type ChatAnswer,
  type ChatMessage,
  type MissedQuestion,
} from "../chat-rules";
import type { KnowledgeChoice } from "../knowledge-rules";

/** What the state of a conversation (useChatThread) makes of an answer that came. */

/** A refusal the sheet of the app already explains (no credits, a cap used up): the chat does not repeat it. */
const SHEET_REASONS = ["insufficient_credits", "credit_cap"];
export const byTheSheet = (view: ErrorView) =>
  view.reason !== undefined && SHEET_REASONS.includes(view.reason);

/** The sources had nothing about the question: the model was not called, nothing was stored nor charged. */
export const NO_SOURCES = "no_sources";

/** A question the sources had nothing about, as the screen keeps it (also "Another answer" that found nothing). */
export interface Missed extends MissedQuestion {
  again: boolean;
}

/** Stopped before a word was written: nothing was kept. */
export const nothingWritten = (answer: ChatAnswer) =>
  answer.finishReason === "stopped" && answer.messageId === null;

/** The answer as the thread shows it; one that wants to change something in the app is the card of its run (5b). */
export const answerMessage = (answer: ChatAnswer): ChatMessage =>
  answer.finishReason === AWAITING_APPROVAL && answer.run !== null
    ? { ...plainMessage("assistant", "", "run"), runId: answer.run.id, run: answer.run }
    : {
        ...plainMessage("assistant", answer.answer),
        id: answer.messageId,
        kind: answer.finishReason === "stopped" ? "stopped" : "message",
        credits: answer.credits,
        tokens: answer.tokens,
        citations: answer.citations,
        knowledge: answer.knowledge,
        webCredits: answer.webCredits,
        rulesCredits: answer.rulesCredits,
        outOfBounds: answer.outOfBounds,
        tools: answer.tools,
        cards: answer.cards,
        unconfirmed: answer.unconfirmed,
        memory: answer.memory ?? null,
      };

/** Whether a question that found nothing searched the sources (the backend says it; before 4c, what it asked). */
export const searchedSources = (answer: ChatAnswer, use: Partial<KnowledgeChoice>) =>
  answer.knowledge.length > 0 ? answer.knowledge.includes("sources") : use.sources !== false;
