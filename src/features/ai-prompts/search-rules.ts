/**
 * The state of the search by meaning (backend module `embeddings`): which model prepares the texts, how many pieces are
 * ready and how far the rebuilding of the index is. Pure.
 */

/** local: on the server of the app, free; provider: the texts go out and spend credits; trial: only to try the app. */
export type SearchEngine = "local" | "provider" | "trial";

export interface SearchView {
  engine: SearchEngine;
  model: string;
  /** never: the index was not built with this model yet, so nobody knows how many pieces there are. */
  state: "never" | "rebuilding" | "ready" | "failed";
  /** The pieces of every source when the last rebuilding started, and how many it has gone over. */
  total: number;
  done: number;
  /** The pieces that can be found by their meaning now, of the whole platform (backend 3.2.3). */
  vectors: number;
  startedAt: string | null;
  finishedAt: string | null;
  /** When the server read all this: the clock of the browser may be another one. */
  readAt: string;
}

export const engineOf = (provider: string): SearchEngine =>
  provider === "local" ? "local" : provider === "fake" ? "trial" : "provider";

/** "local:Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q" → what comes after the last bar. */
export function modelName(model: string): string {
  const name = model.slice(model.indexOf(":") + 1);
  return name.slice(name.lastIndexOf("/") + 1);
}
/** The model Tenshi recommends has a name people can read. */
export const isMiniLm = (model: string): boolean => /multilingual-minilm/i.test(model);

/** The pieces that still wait for their turn; `null`: they were never counted. */
export function pendingPieces(view: SearchView): number | null {
  if (view.state === "never") return null;
  return view.state === "ready" ? 0 : Math.max(0, view.total - view.vectors);
}

/** How far it is, 0 to 100; `null` while it counts how many there are. */
export const progressOf = (view: SearchView): number | null =>
  view.total === 0 ? null : Math.min(100, Math.floor((view.done * 100) / view.total));

const MINUTE = 60_000;
const minutesBetween = (from: string | null, to: string | null): number | null => {
  if (from === null || to === null) return null;
  const spent = Date.parse(to) - Date.parse(from);
  return Number.isFinite(spent) && spent >= 0 ? spent / MINUTE : null;
};

/** How long the last rebuilding took, in whole minutes (at least one); `null` when none ended well. */
export function lastMinutes(view: SearchView): number | null {
  if (view.state !== "ready" || view.done === 0) return null;
  const minutes = minutesBetween(view.startedAt, view.finishedAt);
  return minutes === null ? null : Math.max(1, Math.round(minutes));
}

/** About how many minutes are left, from what it has done so far; `null` while it is too soon to say. */
export function minutesLeft(view: SearchView): number | null {
  const spent = minutesBetween(view.startedAt, view.readAt);
  if (view.state !== "rebuilding" || spent === null || spent < 0.5 || view.done === 0) return null;
  return Math.max(1, Math.ceil((spent / view.done) * (view.total - view.done)));
}
