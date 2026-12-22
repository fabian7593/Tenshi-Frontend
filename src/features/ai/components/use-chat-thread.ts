"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ErrorView } from "@/lib/api-error";
import { useChatMemory } from "@/features/ai-memory";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { reloadConversationAction } from "../actions/chat";
import {
  keptQuestion,
  newConversationId,
  SAME_QUESTION,
  STILL_ANSWERING,
  touched,
} from "../answering-rules";
import {
  lastAnswerIndex,
  plainMessage,
  titleOf,
  type ChatMessage,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";
import type { KnowledgeChoice } from "../knowledge-rules";
import { taskTitle, type UsedTask } from "../tasks-rules";
import {
  answerMessage,
  byTheSheet,
  NO_SOURCES,
  nothingWritten,
  searchedSources,
  type Missed,
} from "./chat-answers";
import { useAnsweringRows, useFollow } from "./use-answering";
import { useChatStream } from "./use-chat-stream";

/**
 * The state of one conversation of the chat: its messages, the list of conversations, the credits left and the level of
 * AI, and what happens when a question is sent, an answer is asked again or stopped. 3.1.27: a new conversation is in the
 * list from the moment its question is sent (its address changes when the answer begins), and a conversation that is
 * answering when it opens is followed until its answer is there. [onElsewhere] hears the conversation that is already
 * answering the same question, which is not asked twice.
 */
export function useChatThread({
  conversation,
  rows,
  onRows: setRows,
  available: firstAvailable,
  onElsewhere,
}: {
  conversation: ConversationView | null;
  /** The list, which the screen keeps from one conversation to the next. */
  rows: readonly ConversationRow[];
  onRows: Dispatch<SetStateAction<readonly ConversationRow[]>>;
  available: number | null;
  onElsewhere: (conversationId: string) => void;
}) {
  const stream = useChatStream();
  const memory = useChatMemory();
  const { following, follow, alive, stopFollowed } = useFollow();
  const [conversationId, setConversationId] = useState(conversation?.id ?? null);
  const [messages, setMessages] = useState<readonly ChatMessage[]>(conversation?.messages ?? []);
  const [available, setAvailable] = useState(firstAvailable);
  const [replacing, setReplacing] = useState<number | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [draft, setDraft] = useState<{ text: string; at: number } | null>(null);
  const [missed, setMissed] = useState<Missed | null>(null);
  // 4b: the summary of the older messages, and a count of the answers that ended (the meter reads the context again)
  const [summary, setSummary] = useState(conversation?.summary ?? null);
  const [version, setVersion] = useState(0);
  const busy = stream.busy || following;
  useAnsweringRows(rows, busy ? conversationId : null, setRows);

  const charge = (credits: number) => {
    if (credits > 0) setAvailable((left) => (left === null ? null : Math.max(0, left - credits)));
  };
  const touch = (id: string, answering: boolean, title?: string) => {
    // One shared with me is not one of mine: it is in its own list
    if (conversation?.readOnly !== true) setRows((list) => touched(list, id, answering, title));
  };
  const failed = (view: ErrorView) => {
    if (!byTheSheet(view)) setError(view);
  };
  const show = (kept: ConversationView, left: number | null) => {
    setMessages(kept.messages);
    setSummary(kept.summary);
    if (left !== null) setAvailable(left);
  };
  /** An answer ended (or a run of the conversation): the credits and the room of the model changed. */
  const ended = () => {
    announceCreditsChanged();
    setVersion((count) => count + 1);
  };
  /**
   * 4b: the conversation as the backend has it after a summary (by hand, or before an answer): the ids of the messages
   * sent here and where the summary goes.
   */
  const reload = async (id: string) => {
    const result = await reloadConversationAction(id);
    if (result.ok === true) show(result.conversation, result.available);
  };
  /** Reads the conversation until it answers no more, and shows it. */
  const followed = async (id: string) => {
    const end = await follow(id);
    if (!alive.current || end === null) return end;
    if (end === "gone") {
      // Nothing was kept: the next question opens a new conversation
      setConversationId(null);
      setRows((list) => list.filter((row) => row.id !== id));
      return end;
    }
    show(end.conversation, end.available);
    touch(id, false);
    ended();
    return end;
  };

  // It was answering when it opened: the person left and came back
  const opened = useRef(conversation?.answering === true ? conversation.id : null);
  const openFollowed = useRef(followed);
  useEffect(() => {
    const id = opened.current;
    opened.current = null;
    if (id !== null) void openFollowed.current(id);
  }, []);

  const takeAddress = (id: string) => {
    // (a person who already went to another screen keeps the address of that one)
    if (alive.current) window.history.replaceState(null, "", `/ai/chat/${id}`);
  };
  /** A conversation made for a file before its first question takes its address and its place in the list. */
  const adopt = (id: string, title: string) => {
    if (conversationId !== null) return;
    setConversationId(id);
    touch(id, false, title);
    takeAddress(id);
  };

  async function send(
    message: string,
    tier: string,
    use: Partial<KnowledgeChoice>,
    /** 5c: the task the question comes from ([message] is its text with the values, as the backend writes it). */
    from: { id: string; values: Record<string, string>; used: UsedTask } | null = null,
    /** Whether the question started (false: it was refused, and nothing was asked). */
  ): Promise<boolean> {
    setError(null);
    // A question the sources had nothing about was never stored: a new question takes its place
    const before = missed !== null && !missed.again ? messages.slice(0, -1) : messages;
    setMissed(null);
    const question = { ...plainMessage("user", message), task: from?.used ?? null };
    const isNew = conversationId === null;
    const id = conversationId ?? newConversationId();
    // Phase 4: a new chat made private tells the memory first, so not even its first question uses it
    if (isNew && memory !== null && !(await memory.beforeNew(id))) {
      if (from === null) setDraft({ text: message, at: Date.now() });
      return false;
    }
    setMessages([...before, question]);
    setConversationId(id);
    touch(id, true, from === null ? titleOf(message) : taskTitle(from.used));
    /** The backend kept nothing: a conversation it opened is not in the list. */
    const nothingKept = () => {
      if (isNew) {
        setConversationId(null);
        setRows((list) => list.filter((row) => row.id !== id));
      } else touch(id, false);
    };
    /** Nothing was asked: the question goes back to the box (the one of a task is in its card), nothing is lost. */
    const giveBack = (left: readonly ChatMessage[]) => {
      setMessages(left);
      if (from === null) setDraft({ text: message, at: Date.now() });
    };
    const outcome = await stream.ask(
      {
        regenerate: false,
        ...(from === null ? { message } : { task: { id: from.id, values: from.values } }),
        conversationId,
        ...(isNew ? { newConversationId: id } : {}),
        tier,
        use,
      },
      (started) => {
        if (isNew) takeAddress(started);
      },
    );
    if (outcome.kind === "done") {
      const { answer } = outcome;
      if (answer.conversationId === null || nothingWritten(answer)) nothingKept();
      else touch(id, false);
      if (nothingWritten(answer)) {
        giveBack(before);
        return false;
      }
      if (answer.finishReason === NO_SOURCES) {
        setMissed({ message, sources: searchedSources(answer, use), use, again: false });
        return true;
      }
      // An answer of the code (what the person asks to remember) comes at once, without a beginning
      if (isNew && answer.conversationId !== null) takeAddress(answer.conversationId);
      setMessages([...before, question, answerMessage(answer)]);
      charge(answer.credits);
      if (answer.conversationId !== null && answer.summarized) await reload(id);
      ended();
      return true;
    }
    if (outcome.kind === "refused") {
      nothingKept();
      giveBack(before);
      failed(outcome.view);
      const answering = outcome.conversationId;
      if (outcome.view.reason === SAME_QUESTION && answering !== null && alive.current)
        onElsewhere(answering);
      // Another tab asked something in this conversation: its answer is followed here too
      if (outcome.view.reason === STILL_ANSWERING && !isNew) await followed(id);
      return false;
    }
    // It broke in the middle: the backend says whether the answer goes on, ended or was never kept
    const end = await followed(id);
    if (end === null) {
      if (outcome.view !== null) failed(outcome.view);
      return true;
    }
    if (end !== "gone" && keptQuestion(end.conversation, message)) return true;
    nothingKept();
    giveBack(end === "gone" ? before : end.conversation.messages);
    if (outcome.view !== null) failed(outcome.view);
    return false;
  }

  async function again(tier: string, use: Partial<KnowledgeChoice>) {
    const index = lastAnswerIndex(messages);
    if (index === null || conversationId === null) return;
    setError(null);
    setMissed(null);
    setReplacing(index);
    touch(conversationId, true);
    const outcome = await stream.ask({ regenerate: true, conversationId, tier, use });
    if (outcome.kind === "lost") await followed(conversationId);
    // The person left: it goes on answering, and the list says when it ends
    if (!alive.current) return;
    setReplacing(null);
    touch(conversationId, false);
    if (outcome.kind !== "done") {
      if (outcome.view !== null) failed(outcome.view);
      return;
    }
    const { answer } = outcome;
    if (answer.finishReason === NO_SOURCES) {
      // Nothing was stored: the answer that was there stays
      const message = messages[index - 1]?.content ?? "";
      setMissed({ message, sources: searchedSources(answer, use), use, again: true });
      return;
    }
    if (nothingWritten(answer)) return;
    const written = answerMessage(answer);
    setMessages((list) => list.map((item, at) => (at === index ? written : item)));
    charge(answer.credits);
    if (answer.summarized) await reload(conversationId);
    ended();
  }

  /** 5b: a run of the conversation ended: its answer (or why it failed) is in the conversation now. */
  async function runEnded() {
    if (conversationId === null) return;
    touch(conversationId, false);
    await reload(conversationId);
    ended();
  }

  /** 4c, "Answer with what it knows": the question the sources had nothing about, asked again with the general knowledge. */
  async function withGeneral(tier: string) {
    if (missed === null) return;
    const use = { ...missed.use, general: true };
    if (missed.again) await again(tier, use);
    else await send(missed.message, tier, use);
  }

  const stop = () => {
    if (stream.busy) void stream.stop();
    else if (conversationId !== null) void stopFollowed(conversationId);
  };

  return {
    conversationId,
    messages,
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
    live: stream.live ?? (following ? "" : null),
    tools: stream.tools,
    busy,
    stopping: stream.stopping,
    adopt,
    send,
    again,
    withGeneral,
    runEnded,
    stop,
  };
}
