"use client";

import { useEffect, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { answerMemoryOf } from "@/features/ai-memory";
import { stopAnswerAction } from "../actions/chat";
import { runFromAnswer } from "../agents-rules";
import {
  cardsOf,
  knowledgeOf,
  readSse,
  revealStep,
  safeUrl,
  tokensOf,
  toolsOf,
  withTool,
  type ChatAnswer,
  type ChatCitation,
  type OutOfBounds,
  type ToolUse,
} from "../chat-rules";
import type { KnowledgeChoice } from "../knowledge-rules";

/** A question of the chat, or "Another answer" to the last question of a conversation. */
export type ChatAsk =
  | {
      regenerate: false;
      message?: string;
      /** 5c: a task with the values of its blanks, instead of a message. */
      task?: { id: string; values: Record<string, string> };
      conversationId: string | null;
      /** 3.1.27: the id of a new conversation, made by the screen. */
      newConversationId?: string;
      tier: string;
      /** 4c: what the question uses (only the kinds the person may choose). */
      use: Partial<KnowledgeChoice>;
    }
  | { regenerate: true; conversationId: string; tier: string; use: Partial<KnowledgeChoice> };

/** How a live answer ended. */
export type ChatOutcome =
  | { kind: "done"; answer: ChatAnswer }
  /** Refused before it started: nothing was asked. [conversationId]: the one that answers it already (3.1.27). */
  | { kind: "refused"; view: ErrorView; conversationId: string | null }
  /** Broken in the middle ([view]), or let go after "Stop" (no [view]): the backend says how it ended. */
  | { kind: "lost"; view: ErrorView | null };

const UNAVAILABLE: ErrorView = { kind: "unavailable" };

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const parse = (data: string): Record<string, unknown> => {
  try {
    return record(JSON.parse(data));
  } catch {
    return {};
  }
};

const textOf = (value: unknown): string | null => (typeof value === "string" ? value : null);
const countOf = (value: unknown): number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0;

/** The data of the event `done`: the same as the JSON answer of the chat. */
function answerOf(data: Record<string, unknown>): ChatAnswer {
  const citations: ChatCitation[] = (Array.isArray(data.citations) ? data.citations : [])
    .map(record)
    .filter((item) => typeof item.n === "number")
    .map((item) => ({
      n: Number(item.n),
      title: textOf(item.title),
      source: textOf(item.source),
      excerpt: textOf(item.excerpt),
      fromAgency: item.from_agency === true,
      attachment: item.attachment === true,
      web: item.web === true,
      url: item.web === true ? safeUrl(item.url) : null,
    }));
  return {
    conversationId: textOf(data.conversation_id),
    messageId: typeof data.message_id === "number" ? data.message_id : null,
    answer: textOf(data.answer) ?? "",
    finishReason: textOf(data.finish_reason) ?? "stop",
    credits: countOf(data.credits),
    tokens: tokensOf(record(data.usage)),
    citations,
    summarized: typeof data.summary === "object" && data.summary !== null,
    knowledge: knowledgeOf(data.knowledge),
    webCredits: countOf(data.web_credits),
    rulesCredits: countOf(data.rules_credits),
    outOfBounds: outOfBoundsOf(data),
    tools: toolsOf(data.tools),
    cards: cardsOf(data.cards),
    unconfirmed: data.unconfirmed === true,
    run: runFromAnswer(data.run),
    memory: answerMemoryOf(data.memory, data.cards),
  };
}

/** 4d: where the rules stopped the question (`stopped.stage`), when the answer is the message for out of bounds. */
function outOfBoundsOf(data: Record<string, unknown>): OutOfBounds | null {
  if (data.finish_reason !== "out_of_bounds") return null;
  return record(data.stopped).stage === "question" ? "question" : "answer";
}

/** A refusal the route of the web answered as JSON (`{ view, conversationId? }`). */
async function refusalOf(response: Response): Promise<ChatOutcome> {
  let body: Record<string, unknown> = {};
  try {
    body = record(await response.json());
  } catch {
    body = {};
  }
  const view = record(body.view);
  return {
    kind: "refused",
    view: typeof view.kind === "string" ? (view as unknown as ErrorView) : UNAVAILABLE,
    conversationId: textOf(body.conversationId),
  };
}

/** "Stop" is asked again when the backend did not know the question yet, and at last the screen lets go. */
const STOP_AGAIN_MS = 700;
const STOP_LETS_GO_MS = 10_000;

/** The longest an answer that already came waits for the even pace to show it all (a hidden tab draws no frames). */
const CATCH_UP_MS = 2000;

/** Show the text at an even pace, unless the person asked the system for less motion or there are no frames to draw. */
const paced = () =>
  typeof window.requestAnimationFrame === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The live answer of the chat (decision d3: a small hook of our own, read top to bottom). `ask` sends a question or asks
 * for another answer through the route of the web and gives the text as it comes (`live`), at an even pace (revealStep);
 * it resolves with how the answer ended, once all of it is shown. `stop` is the "Stop" of the person: the backend ends
 * the answer where it is, and it comes as any other end (3.1.27: closing the page is not a stop, the answer goes on).
 * [onStart] hears the conversation as soon as the backend says it (a new conversation gets its address then).
 */
export function useChatStream() {
  const [live, setLive] = useState<string | null>(null);
  const [tools, setTools] = useState<readonly ToolUse[]>([]);
  const [stopping, setStopping] = useState(false);
  const running = useRef<{ stopper: AbortController; conversationId: string | null } | null>(null);
  // What came, how much of it is shown, the frame that shows more, and who waits for the end of it
  const received = useRef("");
  const shown = useRef(0);
  const frame = useRef<number | null>(null);
  const waiting = useRef<(() => void) | null>(null);

  const halt = () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  const showAll = () => {
    halt();
    shown.current = received.current.length;
    setLive(received.current);
    waiting.current?.();
    waiting.current = null;
  };
  const tick = () => {
    frame.current = null;
    shown.current = revealStep(shown.current, received.current);
    setLive(received.current.slice(0, shown.current));
    if (shown.current < received.current.length) frame.current = window.requestAnimationFrame(tick);
    else {
      waiting.current?.();
      waiting.current = null;
    }
  };
  const push = (text: string) => {
    received.current = text;
    if (!paced()) showAll();
    else frame.current ??= window.requestAnimationFrame(tick);
  };
  /** Resolves when all that came is shown (at most CATCH_UP_MS later). */
  const shownAll = () =>
    new Promise<void>((resolve) => {
      if (shown.current >= received.current.length) {
        resolve();
        return;
      }
      const timer = window.setTimeout(showAll, CATCH_UP_MS);
      waiting.current = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });

  // The person went to another screen: the backend is told that nobody reads this, and it goes on and keeps the answer
  useEffect(
    () => () => {
      halt();
      running.current?.stopper.abort();
    },
    [],
  );

  async function ask(
    request: ChatAsk,
    onStart?: (conversationId: string) => void,
  ): Promise<ChatOutcome> {
    running.current?.stopper.abort();
    const stopper = new AbortController();
    const asked =
      request.conversationId ?? (request.regenerate ? null : (request.newConversationId ?? null));
    const mine = { stopper, conversationId: asked };
    running.current = mine;
    let text = "";
    /** What came so far is not the answer (or nothing came yet). */
    const startOver = () => {
      text = "";
      halt();
      received.current = "";
      shown.current = 0;
      setLive("");
    };
    startOver();
    setTools([]);
    try {
      const response = await fetch("/ai/chat/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
        signal: stopper.signal,
      });
      const isLive = (response.headers.get("content-type") ?? "").includes("text/event-stream");
      if (!response.ok || !isLive || response.body === null) {
        return await refusalOf(response);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const read = readSse(buffer);
        buffer = read.rest;
        for (const event of read.events) {
          const data = parse(event.data);
          if (event.event === "start") {
            const id = textOf(data.conversation_id);
            if (id === null) continue;
            mine.conversationId = id;
            onStart?.(id);
          } else if (event.event === "delta") {
            text += textOf(data.text) ?? "";
            push(text);
          } else if (event.event === "tool") {
            const tool = toolsOf([data])[0];
            if (tool === undefined) continue;
            if (tool.status === "running") startOver();
            setTools((current) => withTool(current, tool));
          } else if (event.event === "restart") {
            // 5b: it said it did something it had not done: what it wrote is not the answer, it writes it again
            startOver();
          } else if (event.event === "done") {
            await shownAll();
            return { kind: "done", answer: answerOf(data) };
          } else if (event.event === "error") {
            return { kind: "lost", view: UNAVAILABLE };
          }
        }
      }
      return { kind: "lost", view: UNAVAILABLE };
    } catch {
      return { kind: "lost", view: stopper.signal.aborted ? null : UNAVAILABLE };
    } finally {
      if (running.current === mine) running.current = null;
      setStopping(false);
      halt();
      setLive(null);
      setTools([]);
    }
  }

  async function stop() {
    const mine = running.current;
    if (mine === null) return;
    if (mine.conversationId === null) {
      mine.stopper.abort();
      return;
    }
    setStopping(true);
    window.setTimeout(() => {
      mine.stopper.abort();
    }, STOP_LETS_GO_MS);
    const first = await stopAnswerAction(mine.conversationId);
    if (first.ok === true && first.stopped) return;
    await new Promise((done) => setTimeout(done, STOP_AGAIN_MS));
    if (running.current === mine) await stopAnswerAction(mine.conversationId);
  }

  return { live, tools, busy: live !== null, stopping, ask, stop };
}
