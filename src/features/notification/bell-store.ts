"use client";

import { useSyncExternalStore } from "react";

/** The unread count is shared by every bell on the page (the top bar and the phone bar), so they never disagree. */
let unread = 0;
const listeners = new Set<() => void>();

export function setUnread(next: number | ((previous: number) => number)): void {
  const value = typeof next === "function" ? next(unread) : next;
  if (value === unread) return;
  unread = value;
  listeners.forEach((listener) => {
    listener();
  });
}

export function useUnread(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => unread,
    () => 0,
  );
}
