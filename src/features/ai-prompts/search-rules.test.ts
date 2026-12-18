import { describe, expect, it } from "vitest";
import {
  engineOf,
  isMiniLm,
  lastMinutes,
  minutesLeft,
  modelName,
  pendingPieces,
  progressOf,
  type SearchView,
} from "./search-rules";

const view = (over: Partial<SearchView> = {}): SearchView => ({
  engine: "local",
  model: "local:Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q",
  state: "ready",
  total: 12_340,
  done: 12_340,
  vectors: 12_340,
  startedAt: "2026-12-16T10:00:00.000Z",
  finishedAt: "2026-12-16T10:12:20.000Z",
  readAt: "2026-12-16T11:00:00.000Z",
  ...over,
});
const running = view({ state: "rebuilding", done: 4_200, vectors: 4_300, finishedAt: null });

describe("the state of the search by meaning", () => {
  it("says the model without the words of the provider", () => {
    expect(modelName("ai:openai/text-embedding-3-small")).toBe("text-embedding-3-small");
    expect(modelName("fake:hashing-384")).toBe("hashing-384");
    expect(isMiniLm(view().model)).toBe(true);
    expect([engineOf("local"), engineOf("ai"), engineOf("fake")]).toEqual([
      "local",
      "provider",
      "trial",
    ]);
  });

  it("counts the pieces that wait", () => {
    expect(pendingPieces(running)).toBe(8_040);
    expect(pendingPieces(view())).toBe(0);
    // A file added while it was going on
    expect(pendingPieces({ ...running, vectors: 12_400 })).toBe(0);
    expect(pendingPieces(view({ state: "never", total: 0 }))).toBeNull();
  });

  it("says how far it is, and nothing while it counts", () => {
    expect(progressOf(running)).toBe(34);
    expect(progressOf(view({ state: "rebuilding", total: 0, done: 0 }))).toBeNull();
  });

  it("says about how long is left from what it has done", () => {
    expect(minutesLeft({ ...running, readAt: "2026-12-16T10:10:00.000Z" })).toBe(20);
    expect(minutesLeft({ ...running, done: 0 })).toBeNull();
    expect(minutesLeft({ ...running, readAt: "2026-12-16T10:00:05.000Z" })).toBeNull();
    expect(minutesLeft(view())).toBeNull();
  });

  it("remembers how long the last one took", () => {
    expect(lastMinutes(view())).toBe(12);
    expect(lastMinutes(view({ finishedAt: "2026-12-16T10:00:02.000Z" }))).toBe(1);
    expect(lastMinutes(running)).toBeNull();
    expect(lastMinutes(view({ startedAt: null }))).toBeNull();
  });
});
