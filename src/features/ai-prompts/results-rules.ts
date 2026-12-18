/**
 * How each version of a prompt does (backend 3.1.10): how many of its answers people found useful, what each one spends
 * and how long it takes (3.2.3). The backend groups both by "<prompt>@<version>". Pure.
 */

/** The days the numbers look back, today included. */
export const RESULT_DAYS = 30;
/** With fewer votes than this in a version, the difference between two may be luck: the page says so. */
export const ENOUGH_VOTES = 30;

export interface VersionResult {
  version: number;
  answers: number;
  votes: number;
  /** 0 to 100; `null`: nobody has voted. */
  usefulPercent: number | null;
  /** `null`: there are no answers to count. */
  creditsEach: number | null;
  /** The average time of an answer, in milliseconds; `null`: there are no answers to time. */
  averageMs: number | null;
}

export interface UsageLine {
  key: string | null;
  calls: number;
  errors: number;
  credits: number;
  /** Without the calls that failed; 0 when there is none. */
  average_ms: number;
}
export interface VotesLine {
  key: string | null;
  total: number;
  useful_percent: number | null;
}

/** "ai.chat@4" → 4, only for [prompt]. */
function versionIn(key: string | null, prompt: string): number | null {
  if (key?.startsWith(`${prompt}@`) !== true) return null;
  const version = Number(key.slice(prompt.length + 1));
  return Number.isInteger(version) ? version : null;
}

export function resultsOf(
  prompt: string,
  usage: readonly UsageLine[],
  votes: readonly VotesLine[],
): VersionResult[] {
  const results = new Map<number, VersionResult>();
  const of = (version: number): VersionResult => {
    const found = results.get(version) ?? {
      version,
      answers: 0,
      votes: 0,
      usefulPercent: null,
      creditsEach: null,
      averageMs: null,
    };
    results.set(version, found);
    return found;
  };
  for (const line of usage) {
    const version = versionIn(line.key, prompt);
    if (version === null) continue;
    const answers = Math.max(0, line.calls - line.errors);
    Object.assign(of(version), {
      answers,
      creditsEach: answers === 0 ? null : line.credits / answers,
      averageMs: answers === 0 || line.average_ms <= 0 ? null : line.average_ms,
    });
  }
  for (const line of votes) {
    const version = versionIn(line.key, prompt);
    if (version === null) continue;
    Object.assign(of(version), { votes: line.total, usefulPercent: line.useful_percent });
  }
  return [...results.values()].sort((a, b) => b.version - a.version);
}

/** The two dates of the period, as the backend takes them ("YYYY-MM-DD", in UTC as its days). */
export function resultPeriod(now: Date): { from: string; to: string } {
  const day = (at: number) => new Date(at).toISOString().slice(0, 10);
  return { from: day(now.getTime() - (RESULT_DAYS - 1) * 86_400_000), to: day(now.getTime()) };
}

/** A test with some votes already, but not enough in one of its versions to tell which is better. */
export const isEarly = (results: readonly (VersionResult | undefined)[]): boolean =>
  results.some((result) => (result?.votes ?? 0) < ENOUGH_VOTES);
