"use client";

import { useEffect, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { contextAction, summarizeAction } from "../actions/context";
import type { ChatContext } from "../chat-rules";

/**
 * 4b: how full the room of the model is for the conversation opened, read again when the level changes and after
 * each answer ([version]), and "Summarize and go on" by hand. Nothing while there is no conversation.
 */
export function useChatContext({
  conversationId,
  tier,
  version,
  initial,
  enabled,
  onSummarized,
}: {
  conversationId: string | null;
  tier: string;
  /** Goes up after each answer that ended. */
  version: number;
  initial: ChatContext | null;
  enabled: boolean;
  /** The conversation is read again: its messages have their ids and the line of the summary its place. */
  onSummarized: (conversationId: string) => Promise<void>;
}) {
  const [context, setContext] = useState<ChatContext | null>(initial);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ErrorView | null>(null);
  // The first reading came with the page
  const first = useRef(initial !== null);

  useEffect(() => {
    if (!enabled || conversationId === null) return;
    if (first.current) {
      first.current = false;
      return;
    }
    let current = true;
    void contextAction(conversationId, tier).then((result) => {
      if (current && result.ok === true) setContext(result.context);
    });
    return () => {
      current = false;
    };
  }, [enabled, conversationId, tier, version]);

  async function summarize(): Promise<boolean> {
    if (conversationId === null) return false;
    setWorking(true);
    setError(null);
    const before = context;
    const result = await summarizeAction(conversationId, tier);
    let done = result.ok === true;
    if (result.ok === true) {
      setContext(result.context);
      await onSummarized(conversationId);
      if (result.credits > 0) announceCreditsChanged();
    } else {
      // The backend may have finished after the web stopped waiting (a slow model): what it has now decides
      const now = await contextAction(conversationId, tier);
      done =
        now.ok === true && before !== null && now.context.parts.summary !== before.parts.summary;
      if (now.ok === true && done) {
        setContext(now.context);
        await onSummarized(conversationId);
        announceCreditsChanged();
      } else setError(result.view);
    }
    setWorking(false);
    return done;
  }

  return {
    context: conversationId === null ? null : context,
    working,
    error,
    summarize,
  };
}
