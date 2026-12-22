"use client";

import { useSyncExternalStore } from "react";
import { fromSaved, SAVED_KEY, toSaved, type TrayItem, type TrayProblem } from "./rules";

/*
  The uploads of the tray, in this tab: a small store every screen can feed (the logo, the files of the AI, an import)
  and the tray reads. The unfinished uploads the tray sends itself are kept in the browser (their name, size and where
  they stopped, never the file), so a reload shows them again.
*/

let items: readonly TrayItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const EMPTY: readonly TrayItem[] = [];

function save(): void {
  try {
    window.localStorage.setItem(SAVED_KEY, toSaved(items));
  } catch {
    // Private mode or full: the tray still works in this page
  }
}

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    items = fromSaved(window.localStorage.getItem(SAVED_KEY));
  } catch {
    items = [];
  }
}

function emit(): void {
  save();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  load();
  listeners.add(listener);
  // The saved uploads were read now: the tray draws them
  if (items.length > 0) queueMicrotask(listener);
  return () => listeners.delete(listener);
}

/** The uploads of the tray, for a component. */
export function useTray(): readonly TrayItem[] {
  return useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
}

/** One upload of the tray now (null when it is no longer there). */
export function itemOf(key: string): TrayItem | null {
  load();
  return items.find((item) => item.key === key) ?? null;
}

export function addItem(item: TrayItem): void {
  load();
  items = [...items, item];
  emit();
}

export function updateItem(key: string, change: Partial<TrayItem>): void {
  items = items.map((item) => (item.key === key ? { ...item, ...change } : item));
  emit();
}

export function removeItem(key: string): void {
  items = items.filter((item) => item.key !== key);
  emit();
}

/** Takes the finished ones out (the tray closes when nothing is left). */
export function clearDone(): void {
  items = items.filter((item) => item.state !== "done");
  emit();
}

let counter = 0;
export const newKey = (): string => {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}`;
};

/** An upload another screen sends: the tray only shows it (no pause; it is not kept across a reload). */
export interface TrackedUpload {
  /** How far it is, 0 to 1. */
  progress: (fraction: number) => void;
  /** [problem] says why when it is not ok: "failed" (it did not arrive, the default) or "refused" (the server answered no). */
  finish: (ok: boolean, problem?: TrayProblem) => void;
}

/** Shows an upload another screen sends (the logo, a file of the AI) in the tray. */
export function trackUpload(file: { name: string; size: number }): TrackedUpload {
  const key = newKey();
  addItem({
    key,
    name: file.name.slice(0, 300) || "file",
    size: file.size,
    sent: 0,
    sending: 0,
    state: "uploading",
    tusId: null,
    resumable: false,
    problem: null,
  });
  return {
    progress: (fraction) => {
      const sent = Math.floor(Math.max(0, Math.min(1, fraction)) * file.size);
      if (itemOf(key)?.state === "uploading") updateItem(key, { sent });
    },
    finish: (ok, problem = "failed") => {
      if (itemOf(key) === null) return;
      updateItem(key, ok ? { state: "done", sent: file.size } : { state: "failed", problem });
    },
  };
}

/** Shows an upload sent with `fetch` (no progress of its own): done when the answer is good. */
export function trackFetch(
  file: { name: string; size: number },
  sending: Promise<Response>,
): Promise<Response> {
  const tracked = trackUpload(file);
  sending.then(
    (response) => {
      // An answer that is not ok means the file arrived and was refused: never "check your connection"
      tracked.finish(response.ok, "refused");
    },
    () => {
      tracked.finish(false);
    },
  );
  return sending;
}
