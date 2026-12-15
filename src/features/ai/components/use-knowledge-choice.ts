"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  KNOWLEDGE_CHOICE_KEY,
  effectiveChoice,
  isOpen,
  readStoredChoice,
  type KnowledgeChoice,
  type KnowledgeKind,
  type KnowledgeView,
} from "../knowledge-rules";

/**
 * 4c: what the chat uses, the choice of the person for the kinds the company leaves open, kept on this device
 * (`localStorage`). A browser that refuses the storage keeps the choice only while the page is open. Without the view
 * of the backend there is no choice: the question sends nothing and the backend uses its defaults.
 */

const listeners = new Set<() => void>();
let fallback: string | null = null;

function read(): string | null {
  try {
    return window.localStorage.getItem(KNOWLEDGE_CHOICE_KEY);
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

function write(raw: string): void {
  fallback = raw;
  try {
    window.localStorage.setItem(KNOWLEDGE_CHOICE_KEY, raw);
  } catch {
    // Refused: the choice lives only in this page
  }
  for (const listener of listeners) listener();
}

/** The choice of the chat and its setter; on the server (and before the page wakes up) the defaults of the company. */
export function useKnowledgeChoice(
  view: KnowledgeView | null,
): [KnowledgeChoice | null, (kind: KnowledgeKind, on: boolean) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const choice = useMemo(
    () => (view === null ? null : effectiveChoice(view, readStoredChoice(raw))),
    [view, raw],
  );
  const choose = (kind: KnowledgeKind, on: boolean) => {
    if (view === null || !isOpen(view.rules[kind])) return;
    write(JSON.stringify({ ...readStoredChoice(read()), [kind]: on }));
  };
  return [choice, choose];
}
