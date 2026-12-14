"use client";

import { useSyncExternalStore } from "react";
import { SOURCES_CHOICE_KEY } from "../chat-rules";

/**
 * Whether the chat asks with the sources: the choice of the person, kept on this device (`localStorage`), off until they
 * turn it on. A browser that refuses the storage keeps the choice only while the page is open.
 */

const listeners = new Set<() => void>();
let fallback = false;

function read(): boolean {
  try {
    return window.localStorage.getItem(SOURCES_CHOICE_KEY) === "on";
  } catch {
    return fallback;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function write(on: boolean): void {
  fallback = on;
  try {
    if (on) window.localStorage.setItem(SOURCES_CHOICE_KEY, "on");
    else window.localStorage.removeItem(SOURCES_CHOICE_KEY);
  } catch {
    // Refused: the choice lives only in this page
  }
  for (const listener of listeners) listener();
}

/** The choice and its setter; on the server (and before the page wakes up) it is off. */
export function useSourcesChoice(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  return [on, write];
}
