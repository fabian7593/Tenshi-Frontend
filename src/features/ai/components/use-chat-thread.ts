"use client";

import { useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { reloadConversationAction } from "../actions/chat";
import {
  lastAnswerIndex,
  titleOf,
  type ChatAnswer,
  type ChatMessage,
  type ConversationRow,
  type ConversationView,
  type MissedQuestion,
} from "../chat-rules";
import type { KnowledgeChoice } from "../knowledge-rules";
import { useChatStream, type ChatOutcome } from "./use-chat-stream";

/** A refusal the sheet of the app already explains (no credits, a cap used up): the chat does not repeat it. */
const SHEET_REASONS = ["insufficient_credits", "credit_cap"];
const byTheSheet = (view: ErrorView) =>
  view.reason !== undefined && SHEET_REASONS.includes(view.reason);

/** How long to wait before reading the conversation again after "Stop" (the backend saves it as the stream closes). */
const SETTLE_WAITS = [400, 800, 1200, 2000, 3500];
const idsOf = (list: readonly ChatMessage[]) =>
  new Set(list.flatMap((item) => (item.id === null ? [] : [item.id])));

const stoppedMessage = (text: string): ChatMessage => ({
  id: null,
  role: "assistant",
  kind: "stopped",
  content: text,
  credits: 0,
  tokens: null,
  citations: [],
  feedback: null,
  knowledge: [],
  webCredits: 0,
  rulesCredits: 0,
  outOfBounds: null,
});

const answerMessage = (answer: ChatAnswer): ChatMessage => ({
  id: answer.messageId,
  role: "assistant",
  kind: answer.finishReason === "stopped" ? "stopped" : "message",
  content: answer.answer,
  credits: answer.credits,
  tokens: answer.tokens,
  citations: answer.citations,
  feedback: null,
  knowledge: answer.knowledge,
  webCredits: answer.webCredits,
  rulesCredits: answer.rulesCredits,
  outOfBounds: answer.outOfBounds,
});

/** Whether a question that found nothing searched the sources (the backend says it; before 4c, what it asked). */
const searchedSources = (answer: ChatAnswer, use: Partial<KnowledgeChoice>) =>
  answer.knowledge.length > 0 ? answer.knowledge.includes("sources") : use.sources !== false;

/** The sources had nothing about the question: the model was not called, nothing was stored nor charged. */
const NO_SOURCES = "no_sources";

/** A question the sources had nothing about, as the screen keeps it (also "Another answer" that found nothing). */
export interface Missed extends MissedQuestion {
  again: boolean;
}

/**
 * The state of one conversation of the chat: its messages, the list of conversations, the credits left and the level of
 * AI, and what happens when a question is sent, an answer is asked again or stopped. A new conversation takes its address
 * (`/ai/chat/<id>`) as soon as the backend says its id, without loading the page again.
 */
export function useChatThread({
  conversation,
  rows: firstRows,
  available: firstAvailable,
}: {
  conversation: ConversationView | null;
  rows: readonly ConversationRow[];
  available: number | null;
}) {
  const stream = useChatStream();
  const [conversationId, setConversationId] = useState(conversation?.id ?? null);
  const [messages, setMessages] = useState<readonly ChatMessage[]>(conversation?.messages ?? []);
  const [rows, setRows] = useState<readonly ConversationRow[]>(firstRows);
  const [available, setAvailable] = useState(firstAvailable);
  const [replacing, setReplacing] = useState<number | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [draft, setDraft] = useState<{ text: string; at: number } | null>(null);
  const [missed, setMissed] = useState<Missed | null>(null);
  // 4b: the summary of the older messages, and a count of the answers that ended (the meter reads the context again)
  const [summary, setSummary] = useState(conversation?.summary ?? null);
  const [version, setVersion] = useState(0);

  const charge = (credits: number) => {
    if (credits > 0) setAvailable((left) => (left === null ? null : Math.max(0, left - credits)));
  };
  const touch = (id: string, title?: string) => {
    setRows((list) => {
      const found = list.find((row) => row.id === id);
      const row = { id, title: found?.title ?? title ?? "", updatedAt: new Date().toISOString() };
      return [row, ...list.filter((item) => item.id !== id)];
    });
  };
  /**
   * The conversation as the backend kept it after "Stop" or an answer broken in the middle, with the ids, what it cost
   * and the credits left. The backend saves it as the stream closes, so it is read again a few times until a message
   * that was not [known] is there; until then (or if it never comes) the screen keeps what it showed.
   */
  const settle = async (id: string, known: ReadonlySet<number>) => {
    for (const wait of SETTLE_WAITS) {
      await new Promise((done) => setTimeout(done, wait));
      const result = await reloadConversationAction(id);
      if (result.ok !== true) return;
      const newest = result.conversation.messages.at(-1);
      if (newest !== undefined && newest.id !== null && !known.has(newest.id)) {
        setMessages(result.conversation.messages);
        if (result.available !== null) setAvailable(result.available);
        return;
      }
    }
  };
  const failed = (view: ErrorView) => {
    if (!byTheSheet(view)) setError(view);
  };
  /**
   * 4b: the conversation as the backend has it after a summary (by hand, or before an answer): the ids of the messages
   * sent here and where the summary goes.
   */
  const reload = async (id: string) => {
    const result = await reloadConversationAction(id);
    if (result.ok !== true) return;
    setMessages(result.conversation.messages);
    setSummary(result.conversation.summary);
    if (result.available !== null) setAvailable(result.available);
  };

  /** A conversation made for a file before its first question takes its address and its place in the list. */
  const adopt = (id: string, title: string) => {
    if (conversationId !== null) return;
    setConversationId(id);
    touch(id, title);
    window.history.replaceState(null, "", `/ai/chat/${id}`);
  };

  async function send(message: string, tier: string, use: Partial<KnowledgeChoice>) {
    setError(null);
    // A question the sources had nothing about was never stored: a new question takes its place
    const kept = missed !== null && !missed.again ? messages.slice(0, -1) : messages;
    setMissed(null);
    const question: ChatMessage = {
      id: null,
      role: "user",
      kind: "message",
      content: message,
      credits: 0,
      tokens: null,
      citations: [],
      feedback: null,
      knowledge: [],
      webCredits: 0,
      rulesCredits: 0,
      outOfBounds: null,
    };
    const before = kept;
    const known = idsOf(before);
    setMessages([...before, question]);
    // Set by the first piece: from then on the backend keeps the question
    const seen = { started: false };
    const isNew = conversationId === null;
    const outcome: ChatOutcome = await stream.ask(
      { regenerate: false, message, conversationId, tier, use },
      (id) => {
        seen.started = true;
        if (!isNew) return;
        setConversationId(id);
        touch(id, titleOf(message));
        window.history.replaceState(null, "", `/ai/chat/${id}`);
      },
    );
    if (outcome.kind === "done" && outcome.answer.finishReason === NO_SOURCES) {
      setMessages([...before, question]);
      setMissed({ message, sources: searchedSources(outcome.answer, use), use, again: false });
      return;
    }
    if (outcome.kind === "done") {
      setMessages([...before, question, answerMessage(outcome.answer)]);
      charge(outcome.answer.credits);
      announceCreditsChanged();
      if (outcome.answer.conversationId !== null) {
        touch(outcome.answer.conversationId, titleOf(message));
        if (outcome.answer.summarized) await reload(outcome.answer.conversationId);
      }
      setVersion((count) => count + 1);
      return;
    }
    if (seen.started && outcome.conversationId !== null) {
      // The backend keeps the question and what was written: it stays on screen until it is read back
      if (outcome.kind === "stopped")
        setMessages([...before, question, stoppedMessage(outcome.text)]);
      else failed(outcome.view);
      await settle(outcome.conversationId, known);
      announceCreditsChanged();
      setVersion((count) => count + 1);
      return;
    }
    // Nothing reached the model: the question goes back to the box, nothing is lost
    setMessages(before);
    setDraft({ text: message, at: Date.now() });
    if (outcome.kind === "failed") failed(outcome.view);
  }

  async function again(tier: string, use: Partial<KnowledgeChoice>) {
    const index = lastAnswerIndex(messages);
    if (index === null || conversationId === null) return;
    setError(null);
    setMissed(null);
    const known = idsOf(messages);
    setReplacing(index);
    const outcome = await stream.ask({ regenerate: true, conversationId, tier, use });
    setReplacing(null);
    if (outcome.kind === "done" && outcome.answer.finishReason === NO_SOURCES) {
      // Nothing was stored: the answer that was there stays
      const question = messages[index - 1]?.content ?? "";
      setMissed({
        message: question,
        sources: searchedSources(outcome.answer, use),
        use,
        again: true,
      });
      return;
    }
    if (outcome.kind === "done") {
      const answer = answerMessage(outcome.answer);
      setMessages((list) => list.map((item, at) => (at === index ? answer : item)));
      charge(outcome.answer.credits);
      announceCreditsChanged();
      touch(conversationId);
      if (outcome.answer.summarized) await reload(conversationId);
      setVersion((count) => count + 1);
    } else if (outcome.kind === "stopped") {
      const kept = stoppedMessage(outcome.text);
      setMessages((list) => list.map((item, at) => (at === index ? kept : item)));
      await settle(conversationId, known);
      announceCreditsChanged();
      setVersion((count) => count + 1);
    } else failed(outcome.view);
  }

  /** 4c, "Answer with what it knows": the question the sources had nothing about, asked again with the general knowledge. */
  async function withGeneral(tier: string) {
    if (missed === null) return;
    const use = { ...missed.use, general: true };
    if (missed.again) await again(tier, use);
    else await send(missed.message, tier, use);
  }

  return {
    conversationId,
    messages,
    rows,
    setRows,
    available,
    replacing,
    error,
    draft,
    missed,
    summary,
    version,
    reload,
    clearError: () => {
      setError(null);
    },
    live: stream.live,
    busy: stream.busy,
    adopt,
    send,
    again,
    withGeneral,
    stop: stream.stop,
  };
}
