"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

/**
 * A question written in another place (Ctrl+K) that the chat opens with, waiting in its box: the person reads it and sends
 * it. It lives in the memory of this tab and not in the address: an address stays in the history and in the logs, and a
 * link of somebody else could then write a question in the name of the person.
 */
const CHAT = "/ai/chat";

let waiting: string | null = null;
const listeners = new Set<() => void>();

function put(question: string | null): void {
  waiting = question;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Leaves [question] for the chat. Who calls it then goes to `/ai/chat`, the page of a new conversation. */
export const offerQuestion = (question: string): void => {
  put(question);
};

/** Gives [write] the question that waits, once, and only in a new conversation: an open one is about something else. */
export function useOfferedQuestion(write: (question: string) => void): void {
  const question = useSyncExternalStore(
    subscribe,
    () => waiting,
    () => null,
  );
  const isNew = usePathname() === CHAT;
  const onQuestion = useEffectEvent(write);
  useEffect(() => {
    if (question === null || !isNew) return;
    onQuestion(question);
    put(null);
  }, [question, isNew]);
}
