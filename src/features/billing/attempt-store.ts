import { onRefusedRequest } from "@/lib/drawn-for/browser";
import { serializeAttempt, type Attempt } from "./attempt-rules";

/**
 * What the checkout and the return page remember in the tab (`sessionStorage`: it survives a reload and a step back, and
 * dies with the tab). Nothing secret is kept: an `Idempotency-Key` made for one attempt, the way of paying it was started
 * with, and the moment the person arrived at the return page. A browser that refuses the storage simply forgets.
 */

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * The store can be followed (`useSyncExternalStore`): the page reads it as it is NOW, and re-draws when this tab (or
 * another tab of the same site) changes it.
 */
const listeners = new Set<() => void>();
const changed = (): void => {
  for (const listener of listeners) listener();
};

export function subscribeAttempts(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** What the tab holds under `slot`, as text (what `useSyncExternalStore` compares), or `null`. */
export function attemptSnapshot(slot: string): string | null {
  try {
    return storage()?.getItem(slot) ?? null;
  } catch {
    return null;
  }
}

/** Keeps the attempt BEFORE the call is made: a reload in the middle of it must find it. */
export function writeAttempt(slot: string, attempt: Attempt): void {
  try {
    storage()?.setItem(slot, serializeAttempt(attempt));
  } catch {
    // The storage is full or refused: the attempt lives only in this page
  }
  changed();
}

/** Forgets the attempt: only after the backend gave a clear answer (paid, refused, failed, unknown, canceled). */
export function clearAttempt(slot: string): void {
  try {
    storage()?.removeItem(slot);
  } catch {
    // Nothing to forget
  }
  changed();
}

/**
 * While the call of an attempt runs: when the web refuses that very call at the door because another tab changed the
 * company (`409`, the window «This page is out of date»), nothing reached the backend, so the attempt is over like after
 * any clear answer and the next try gets a new key. Returns the end of the watch.
 */
export function forgetIfRefused(slot: string, key: string): () => void {
  return onRefusedRequest((body) => {
    if (body.includes(key)) clearAttempt(slot);
  });
}

const arrivalSlot = (reference: string): string => `tenshi.arrival:${reference}`;

/** When the person arrived at the return page of this payment (milliseconds), or `null`. */
export function readArrival(reference: string): number | null {
  try {
    const raw = storage()?.getItem(arrivalSlot(reference)) ?? null;
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeArrival(reference: string, at: number): void {
  try {
    storage()?.setItem(arrivalSlot(reference), String(at));
  } catch {
    // The count then starts again with each page
  }
}
