"use client";

import { useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { readSse, type ChatAnswer, type ChatCitation } from "../chat-rules";

/** A question of the chat, or "Another answer" to the last question of a conversation. */
export type ChatAsk =
  | { regenerate: false; message: string; conversationId: string | null; tier: string }
  | { regenerate: true; conversationId: string; tier: string };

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
    }));
  return {
    conversationId: textOf(data.conversation_id),
    messageId: typeof data.message_id === "number" ? data.message_id : null,
    answer: textOf(data.answer) ?? "",
    finishReason: textOf(data.finish_reason) ?? "stop",
    credits: countOf(data.credits),
    citations,
  };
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

/**
 * The live answer of the chat (decision d3: a small hook of our own, read top to bottom). `ask` sends a question or asks
 * for another answer through the route of the web and gives the text as it comes (`live`); it resolves with how the answer
 * ended. `stop` is the "Stop" of the person: the request is aborted, the model stops and what was written is kept.
 * [onStart] hears the conversation as soon as the backend says it (a new conversation has its id with the first piece).
 */
export function useChatStream() {
  const [live, setLive] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);

  async function ask(
    request: ChatAsk,
    onStart?: (conversationId: string) => void,
  ): Promise<ChatOutcome> {
    running.current?.abort();
    const stopper = new AbortController();
    running.current = stopper;
    let conversationId = request.conversationId;
    let text = "";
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
            setLive(text);
          } else if (event.event === "done") {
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
      setLive(null);
    }
  }

  function stop() {
    running.current?.abort();
  }

  return { live, busy: live !== null, ask, stop };
}
