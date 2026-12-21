"use client";

import { useEffect, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { deliveryAction, sendTestAction } from "../actions/webhooks";
import { isFinished, type DeliveryView } from "../rules";

/** How often a test is asked about, and for how long, before saying it is still on its way. */
const ASK_EVERY_MS = 1_000;
const ASK_TIMES = 20;

export type TestState =
  | { phase: "idle" }
  | { phase: "sending" }
  | { phase: "done"; delivery: DeliveryView }
  | { phase: "waiting" }
  | { phase: "error"; view: ErrorView };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** "Send a test" of a destination, followed until it arrives or does not (the backend tries a test once). */
export function useTest(platform: boolean) {
  const [state, setState] = useState<TestState>({ phase: "idle" });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = async (destinationId: number): Promise<TestState> => {
    setState({ phase: "sending" });
    const sent = await sendTestAction(platform, destinationId);
    if (sent.ok !== true) {
      const failed: TestState = { phase: "error", view: sent.view };
      if (alive.current) setState(failed);
      return failed;
    }
    let last = sent.value;
    for (let time = 0; time < ASK_TIMES && alive.current && !isFinished(last); time += 1) {
      await pause(ASK_EVERY_MS);
      const asked = await deliveryAction(platform, last.id);
      if (asked.ok === true) last = asked.value;
    }
    const ended: TestState = isFinished(last)
      ? { phase: "done", delivery: last }
      : { phase: "waiting" };
    if (alive.current) setState(ended);
    return ended;
  };

  return {
    state,
    run,
    reset: () => {
      setState({ phase: "idle" });
    },
  };
}
