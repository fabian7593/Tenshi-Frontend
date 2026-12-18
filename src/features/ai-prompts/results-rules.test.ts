import { describe, expect, it } from "vitest";
import { isEarly, resultPeriod, resultsOf } from "./results-rules";

describe("how each version does", () => {
  it("joins what each version spends and its votes, and leaves the other prompts out", () => {
    expect(
      resultsOf(
        "ai.chat",
        [
          { key: "ai.chat@4", calls: 110, errors: 10, credits: 310, average_ms: 1840 },
          { key: "ai.chat@5", calls: 2, errors: 2, credits: 0, average_ms: 0 },
          { key: "ai.chat.app@4", calls: 9, errors: 0, credits: 9, average_ms: 5 },
          { key: null, calls: 7, errors: 0, credits: 1, average_ms: 5 },
        ],
        [
          { key: "ai.chat@4", total: 50, useful_percent: 82 },
          { key: "ai.chat@3", total: 1, useful_percent: 0 },
        ],
      ),
    ).toEqual([
      { version: 5, answers: 0, votes: 0, usefulPercent: null, creditsEach: null, averageMs: null },
      { version: 4, answers: 100, votes: 50, usefulPercent: 82, creditsEach: 3.1, averageMs: 1840 },
      { version: 3, answers: 0, votes: 1, usefulPercent: 0, creditsEach: null, averageMs: null },
    ]);
  });

  it("looks back thirty days, today included", () => {
    expect(resultPeriod(new Date("2026-12-16T01:00:00.000Z"))).toEqual({
      from: "2026-11-17",
      to: "2026-12-16",
    });
  });

  it("says it is early while one of the versions has few votes", () => {
    const of = (votes: number) => ({
      version: 1,
      answers: 0,
      votes,
      usefulPercent: null,
      creditsEach: null,
      averageMs: null,
    });
    expect(isEarly([of(40), undefined])).toBe(true);
    expect(isEarly([of(40), of(29)])).toBe(true);
    expect(isEarly([of(40), of(30)])).toBe(false);
  });
});
