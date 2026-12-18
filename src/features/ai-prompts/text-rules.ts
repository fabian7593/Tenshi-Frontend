/**
 * The text of a prompt and its blanks: `{{name}}` is something a person wrote (the server cleans it, so it cannot give
 * orders to the AI) and `{{{name}}}` something the app puts as it is. The same rule as the backend, which checks again.
 */
const BLANK =
  /\{\{\{\s*([A-Za-z_][A-Za-z0-9_]{0,63})\s*\}\}\}|\{\{\s*([A-Za-z_][A-Za-z0-9_]{0,63})\s*\}\}/g;

export interface BlanksRead {
  /** The names, in the order they appear. */
  names: string[];
  /** The ones written in both ways: the backend does not take them. */
  mixed: string[];
}

export function readBlanks(text: string): BlanksRead {
  const found = new Map<string, boolean>();
  const mixed = new Set<string>();
  for (const match of text.matchAll(BLANK)) {
    const asIs = match[1] !== undefined;
    const name = match[1] ?? match[2] ?? "";
    const before = found.get(name);
    if (before !== undefined && before !== asIs) mixed.add(name);
    found.set(name, asIs);
  }
  return { names: [...found.keys()], mixed: [...mixed] };
}

/** What the person is writing: a version that is not saved yet. */
export interface VersionText {
  text: string;
  temperature: number | null;
  notes: string;
}

export type TextProblem = "empty" | "long" | "mixed" | "temperature";

/** Why [draft] cannot be saved; empty when it can. */
export function problemsOf(draft: VersionText, maxText: number, maxTemperature: number) {
  const problems: TextProblem[] = [];
  if (draft.text.trim() === "") problems.push("empty");
  if (draft.text.length > maxText) problems.push("long");
  if (readBlanks(draft.text).mixed.length > 0) problems.push("mixed");
  if (draft.temperature !== null && (draft.temperature < 0 || draft.temperature > maxTemperature))
    problems.push("temperature");
  return problems;
}

/** The text a kept draft was saved as, or `null` when it is not one. */
export function readKept(raw: string | null): VersionText | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<VersionText> | null;
    if (typeof value?.text !== "string" || typeof value.notes !== "string") return null;
    const { temperature } = value;
    return {
      text: value.text,
      notes: value.notes,
      temperature: typeof temperature === "number" ? temperature : null,
    };
  } catch {
    return null;
  }
}
