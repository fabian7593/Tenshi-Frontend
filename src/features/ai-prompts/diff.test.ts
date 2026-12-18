import { describe, expect, it } from "vitest";
import { diffLines, foldSame, hasChanges, type DiffLine } from "./diff";

const shown = (lines: readonly DiffLine[]) =>
  lines.map(
    (line) =>
      ({ same: " ", removed: "-", added: "+" })[line.kind] +
      line.pieces.map((piece) => (piece.changed ? `[${piece.text}]` : piece.text)).join(""),
  );

describe("what changed between two versions", () => {
  it("shows the lines that went, the ones that came and only the words that changed", () => {
    expect(
      shown(
        diffLines("Be kind.\nAnswer in five lines.\nBye", "Be kind.\nAnswer in two lines.\nBye"),
      ),
    ).toEqual([" Be kind.", "-Answer in [five] lines.", "+Answer in [two] lines.", " Bye"]);
  });

  it("marks whole a line that has nothing to do with the one before", () => {
    expect(shown(diffLines("one", "two"))).toEqual(["-one", "+two"]);
  });

  it("finds a line added in the middle without touching the rest", () => {
    expect(shown(diffLines("a\nb\nc", "a\nb\nnew\nc"))).toEqual([" a", " b", "+new", " c"]);
    expect(shown(diffLines("a\nb\nc", "a\nc"))).toEqual([" a", "-b", " c"]);
  });

  it("works with a text in Japanese", () => {
    expect(hasChanges(diffLines("短く答える", "丁寧に答える"))).toBe(true);
  });

  it("knows when both are the same", () => {
    expect(hasChanges(diffLines("a\nb", "a\nb"))).toBe(false);
  });

  it("closes the long parts without changes and keeps the lines around a change", () => {
    const before = Array.from({ length: 12 }, (_, index) => `line ${String(index)}`);
    const after = before.map((line, index) => (index === 6 ? "changed" : line));
    const rows = foldSame(diffLines(before.join("\n"), after.join("\n")));
    expect(rows.map((row) => (row.kind === "gap" ? row.lines.length : row.kind))).toEqual([
      4,
      "same",
      "same",
      "removed",
      "added",
      "same",
      "same",
      3,
    ]);
  });

  it("does not freeze the page with two long texts that share nothing", () => {
    const text = (word: string) =>
      Array.from({ length: 5000 }, (_, index) => `${word} ${String(index)}`).join("\n");
    const started = performance.now();
    expect(diffLines(text("a"), text("b"))).toHaveLength(10_000);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
