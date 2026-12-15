"use client";

import { useEffect, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import {
  knowledgeOf,
  readSse,
  revealStep,
  safeUrl,
  tokensOf,
  type ChatAnswer,
  type ChatCitation,
  type OutOfBounds,
} from "../chat-rules";
import type { KnowledgeChoice } from "../knowledge-rules";

/** A question of the chat, or "Another answer" to the last question of a conversation. */
export type ChatAsk =
  | {
      regenerate: false;
      message: string;
      conversationId: string | null;
      tier: string;
      /** 4c: what the question uses (only the kinds the person may choose). */
      use: Partial<KnowledgeChoice>;
    }
  | { regenerate: true; conversationId: string; tier: string; use: Partial<KnowledgeChoice> };

/** How a live answer ended. */
export type ChatOutcome =
  | { kind: "done"; answer: ChatAnswer }
  /** The person pressed "Stop": the backend keeps what was written ([text]) and charges only that. */
  | { kind: "stopped"; conversationId: string | null; text: string }
  /** Refused before it started (`view`: no credits, a cap, a limit...), or broken in the middle. */
  | { kind: "failed"; view: ErrorView; conversationId: string | null };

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
  };
}

/** 4d: where the rules stopped the question (`stopped.stage`), when the answer is the message for out of bounds. */
function outOfBoundsOf(data: Record<string, unknown>): OutOfBounds | null {
  if (data.finish_reason !== "out_of_bounds") return null;
  return record(data.stopped).stage === "question" ? "question" : "answer";
}

/** The view of a refusal the route of the web answered as JSON (`{ view }`). */
async function refusalOf(response: Response): Promise<ErrorView> {
  try {
    const view = record(record(await response.json()).view);
    return typeof view.kind === "string" ? (view as unknown as ErrorView) : UNAVAILABLE;
  } catch {
    return UNAVAILABLE;
  }
}

/** The longest an answer that already came waits for the even pace to show it all (a hidden tab draws no frames). */
const CATCH_UP_MS = 2000;

/** Show the text at an even pace, unless the person asked the system for less motion or there are no frames to draw. */
const paced = () =>
  typeof window.requestAnimationFrame === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The live answer of the chat (decision d3: a small hook of our own, read top to bottom). `ask` sends a question or asks
 * for another answer through the route of the web and gives the text as it comes (`live`), at an even pace (revealStep);
 * it resolves with how the answer ended, once all of it is shown. `stop` is the "Stop" of the person: the request is
 * aborted, the model stops and what was written is kept. [onStart] hears the conversation as soon as the backend says it
 * (a new conversation has its id with the first piece).
 */
export function useChatStream() {
  const [live, setLive] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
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

  useEffect(() => halt, []);

  async function ask(
    request: ChatAsk,
    onStart?: (conversationId: string) => void,
  ): Promise<ChatOutcome> {
    running.current?.abort();
    const stopper = new AbortController();
    running.current = stopper;
    let conversationId = request.conversationId;
    let text = "";
    halt();
    received.current = "";
    shown.current = 0;
    setLive("");
    try {
      const response = await fetch("/ai/chat/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
        signal: stopper.signal,
      });
      const isLive = (response.headers.get("content-type") ?? "").includes("text/event-stream");
      if (!response.ok || !isLive || response.body === null) {
        return { kind: "failed", view: await refusalOf(response), conversationId };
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
            conversationId = textOf(data.conversation_id) ?? conversationId;
            if (conversationId !== null) onStart?.(conversationId);
          } else if (event.event === "delta") {
            text += textOf(data.text) ?? "";
            push(text);
          } else if (event.event === "done") {
            await shownAll();
            return { kind: "done", answer: answerOf(data) };
          } else if (event.event === "error") {
            return { kind: "failed", view: UNAVAILABLE, conversationId };
          }
        }
      }
      return { kind: "failed", view: UNAVAILABLE, conversationId };
    } catch {
      return stopper.signal.aborted
        ? { kind: "stopped", conversationId, text }
        : { kind: "failed", view: UNAVAILABLE, conversationId };
    } finally {
      if (running.current === stopper) running.current = null;
      halt();
      setLive(null);
    }
  }

  function stop() {
    running.current?.abort();
  }

  return { live, busy: live !== null, ask, stop };
}
