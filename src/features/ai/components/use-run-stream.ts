"use client";

import { useEffect, useRef, useState } from "react";
import { readRunAction } from "../actions/agents";
import {
  isOpen,
  lastStep,
  runFromEvent,
  stepFromEvent,
  withStep,
  type RunStepView,
  type RunView,
} from "../agents-rules";
import { readSse } from "../chat-rules";

/** How long the screen waits before it opens the stream again after the connection dropped (it doubles up to 10 s). */
const RECONNECT_MS = 1000;
const RECONNECT_MAX_MS = 10_000;

/**
 * Follows the run while it works: `GET /ai/runs/<id>/events?after=<last step seen>` through the web. Each step arrives
 * once; `pause` or `done` end the stream with the run as it stopped. An `error` reads the run again (failed, or still
 * working after a hiccup). When the connection drops, it opens it again from the last step it saw.
 */
export function useRunStream(initial: RunView) {
  const [run, setRun] = useState(initial);
  const [steps, setSteps] = useState<readonly RunStepView[]>(initial.steps);
  const [reconnecting, setReconnecting] = useState(false);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const open = isOpen(run);

  /** The run and its steps as an answer of the backend has them (a decision, a retry, a read). */
  const take = (next: RunView) => {
    setRun(next);
    setSteps((current) =>
      next.steps.reduce<readonly RunStepView[]>((all, step) => withStep(all, step), current),
    );
  };

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    // A function: the state of the signal changes while the reads wait
    const gone = () => controller.signal.aborted;
    let wait = RECONNECT_MS;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const again = () => {
      setReconnecting(true);
      timer = setTimeout(() => {
        void follow();
      }, wait);
      wait = Math.min(RECONNECT_MAX_MS, wait * 2);
    };
    const follow = async (): Promise<void> => {
      let end: "stopped" | "error" | null = null;
      try {
        const after = lastStep(stepsRef.current);
        const response = await fetch(
          `/ai/runs/${encodeURIComponent(initial.id)}/events${after === null ? "" : `?after=${String(after)}`}`,
          { signal: controller.signal, headers: { accept: "text/event-stream" } },
        );
        if (!response.ok || response.body === null) throw new Error("no stream");
        setReconnecting(false);
        wait = RECONNECT_MS;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const read = readSse(buffer);
          buffer = read.rest;
          for (const event of read.events) {
            let data: unknown = null;
            try {
              data = JSON.parse(event.data);
            } catch {
              data = null;
            }
            if (event.event === "step") {
              const step = stepFromEvent(data);
              if (step !== null) setSteps((current) => withStep(current, step));
            } else if (event.event === "pause" || event.event === "done") {
              setRun((current) => runFromEvent(data, current));
              end = "stopped";
            } else if (event.event === "error") {
              end = "error";
            }
          }
        }
      } catch {
        if (gone()) return;
      }
      if (gone() || end === "stopped") return;
      if (end === "error") {
        const read = await readRunAction(initial.id);
        if (gone()) return;
        if (read.ok === true) {
          take(read.run);
          if (!isOpen(read.run)) return;
        }
      }
      again();
    };
    void follow();
    return () => {
      controller.abort();
      if (timer !== null) clearTimeout(timer);
    };
    // The stream opens again when the run goes back to work (after a decision or a retry)
  }, [open, initial.id]);

  return { run, take, steps, reconnecting };
}
