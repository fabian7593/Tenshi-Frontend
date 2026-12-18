/**
 * What changed between two texts, line by line, as the tools of code show it: "−" for what is gone, "+" for what is
 * new, and inside a line that changed, only the words that did. Pure.
 */

export interface Piece {
  text: string;
  /** This part of the line is what changed. */
  changed: boolean;
}

export interface DiffLine {
  kind: "same" | "removed" | "added";
  pieces: readonly Piece[];
}

/** Lines without changes that nobody opened yet. */
export interface DiffGap {
  kind: "gap";
  lines: readonly DiffLine[];
}

type Step<T> = { kind: DiffLine["kind"]; value: T };

/** Over this many comparisons the middle is said as removed and added whole: two texts that share almost nothing. */
const MAX_WORK = 4_000_000;

/** The shortest way from [from] to [to] (the longest common part stays). */
export function stepsBetween<T>(from: readonly T[], to: readonly T[]): Step<T>[] {
  let start = 0;
  while (start < from.length && start < to.length && from[start] === to[start]) start += 1;
  let end = 0;
  while (
    end < from.length - start &&
    end < to.length - start &&
    from[from.length - 1 - end] === to[to.length - 1 - end]
  )
    end += 1;
  const same = (values: readonly T[]): Step<T>[] =>
    values.map((value) => ({ kind: "same", value }));
  return [
    ...same(from.slice(0, start)),
    ...middle(from.slice(start, from.length - end), to.slice(start, to.length - end)),
    ...same(from.slice(from.length - end)),
  ];
}

function middle<T>(from: readonly T[], to: readonly T[]): Step<T>[] {
  const removed = from.map((value): Step<T> => ({ kind: "removed", value }));
  const added = to.map((value): Step<T> => ({ kind: "added", value }));
  if (from.length * to.length === 0 || from.length * to.length > MAX_WORK)
    return [...removed, ...added];
  // common[i][j]: how much the rest of both, from i and from j, still has in common
  const width = to.length + 1;
  const common = new Uint32Array((from.length + 1) * width);
  const at = (i: number, j: number) => common[i * width + j] ?? 0;
  for (let i = from.length - 1; i >= 0; i -= 1)
    for (let j = to.length - 1; j >= 0; j -= 1)
      common[i * width + j] =
        from[i] === to[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const steps: Step<T>[] = [];
  let i = 0;
  let j = 0;
  while (i < from.length && j < to.length) {
    if (from[i] === to[j]) {
      steps.push({ kind: "same", value: from[i] as T });
      i += 1;
      j += 1;
    } else if (at(i + 1, j) >= at(i, j + 1)) steps.push(removed[i++] as Step<T>);
    else steps.push(added[j++] as Step<T>);
  }
  return [...steps, ...removed.slice(i), ...added.slice(j)];
}

const words = (line: string): string[] => line.match(/\s+|[\p{L}\p{N}_]+|./gu) ?? [];
const whole = (text: string): Piece[] => [{ text, changed: false }];

/** A line that became another one: the words that changed in each. Two lines that share nothing are marked whole. */
function changedPieces(before: string, after: string): { removed: Piece[]; added: Piece[] } {
  const steps = stepsBetween(words(before), words(after));
  const kept = steps.filter((step) => step.kind === "same" && step.value.trim() !== "").length;
  if (kept === 0) return { removed: whole(before), added: whole(after) };
  const side = (kind: "removed" | "added"): Piece[] =>
    steps
      .filter((step) => step.kind === "same" || step.kind === kind)
      .reduce<Piece[]>((pieces, step) => {
        const last = pieces.at(-1);
        const changed = step.kind === kind;
        if (last?.changed === changed) last.text += step.value;
        else pieces.push({ text: step.value, changed });
        return pieces;
      }, []);
  return { removed: side("removed"), added: side("added") };
}

/** The lines of both texts, with the words that changed marked when a line became another one. */
export function diffLines(before: string, after: string): DiffLine[] {
  const steps = stepsBetween(before.split("\n"), after.split("\n"));
  const lines: DiffLine[] = [];
  for (let index = 0; index < steps.length;) {
    const step = steps[index];
    if (step === undefined) break;
    if (step.kind === "same") {
      lines.push({ kind: "same", pieces: whole(step.value) });
      index += 1;
      continue;
    }
    // A block of changes: first what is gone, then what is new, paired in order
    let end = index;
    while (steps[end] !== undefined && steps[end]?.kind !== "same") end += 1;
    const block = steps.slice(index, end);
    const removed = block.filter((item) => item.kind === "removed").map((item) => item.value);
    const added = block.filter((item) => item.kind === "added").map((item) => item.value);
    const pairs = removed.map((line, place) => {
      const other = added[place];
      return other === undefined ? null : changedPieces(line, other);
    });
    removed.forEach((line, place) => {
      lines.push({ kind: "removed", pieces: pairs[place]?.removed ?? whole(line) });
    });
    added.forEach((line, place) => {
      lines.push({ kind: "added", pieces: pairs[place]?.added ?? whole(line) });
    });
    index = end;
  }
  return lines;
}

export const hasChanges = (lines: readonly DiffLine[]): boolean =>
  lines.some((line) => line.kind !== "same");

/** Lines kept around a change, to know where it is. */
const AROUND = 2;

/** The same lines with the long parts without changes closed, to open them with a button. */
export function foldSame(lines: readonly DiffLine[]): (DiffLine | DiffGap)[] {
  const near = lines.map((_, index) =>
    lines
      .slice(Math.max(0, index - AROUND), index + AROUND + 1)
      .some((other) => other.kind !== "same"),
  );
  const folded: (DiffLine | DiffGap)[] = [];
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (line === undefined) break;
    if (near[index] === true) {
      folded.push(line);
      index += 1;
      continue;
    }
    let end = index;
    while (end < lines.length && near[end] !== true) end += 1;
    const gap = lines.slice(index, end);
    // Closing one line would hide it behind a button as tall as the line
    if (gap.length > 1) folded.push({ kind: "gap", lines: gap });
    else folded.push(...gap);
    index = end;
  }
  return folded;
}
