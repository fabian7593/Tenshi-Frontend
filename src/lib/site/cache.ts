import type { Answer } from "./resolve";

/**
 * A short memory of what the backend answered about a name, in the memory of this server. It is what keeps a stranger from
 * turning every visit into a question to the backend:
 *
 * - an answer is kept 30 seconds, and a "nobody" 5 (a domain that was just connected must open at once);
 * - one question at a time per name: the other visits wait for the same answer;
 * - a limit of entries: the "nobody" ones leave first, so made-up names never push a company out;
 * - a budget of questions about names that are not a known company, for each visitor and for all of them together: a
 *   thousand made-up names are not a thousand questions, and who tries them does not spend the questions of the others.
 *   A known company is always asked again when its answer is old;
 * - when the backend does not answer, the last answer stays.
 */

export interface LookupCacheOptions<T> {
  /** Asks the backend. It may answer `unavailable`; it must not throw (a throw counts as `unavailable`). */
  ask: (key: string) => Promise<Answer<T>>;
  now?: () => number;
  foundMs?: number;
  missingMs?: number;
  maxEntries?: number;
  /** Questions about names that are not a known company, at most this many for one visitor in each window. */
  budget?: number;
  /** The same for all the visitors together: nobody with many addresses reaches the backend without end. */
  totalBudget?: number;
  budgetWindowMs?: number;
}

export interface LookupCache<T> {
  /** `visitor`: the IP address of who asks; without one, they all share a budget. */
  get(key: string, visitor?: string): Promise<Answer<T>>;
  /** Forgets a name: the next visit asks again. */
  forget(key: string): void;
  clear(): void;
  readonly size: number;
}

interface Entry<T> {
  answer: Exclude<Answer<T>, { kind: "unavailable" }>;
  until: number;
}

export const FOUND_MS = 30_000;
export const MISSING_MS = 5_000;
export const MAX_ENTRIES = 1_000;
export const BUDGET = 20;
export const TOTAL_BUDGET = 500;
export const BUDGET_WINDOW_MS = 5_000;

export function createLookupCache<T>(options: LookupCacheOptions<T>): LookupCache<T> {
  const now = options.now ?? Date.now;
  const foundMs = options.foundMs ?? FOUND_MS;
  const missingMs = options.missingMs ?? MISSING_MS;
  const maxEntries = options.maxEntries ?? MAX_ENTRIES;
  const budget = options.budget ?? BUDGET;
  const totalBudget = options.totalBudget ?? TOTAL_BUDGET;
  const windowMs = options.budgetWindowMs ?? BUDGET_WINDOW_MS;

  const entries = new Map<string, Entry<T>>();
  const asking = new Map<string, Promise<Answer<T>>>();
  /** The questions of this window by visitor. It never holds more than `totalBudget` of them. */
  const spentBy = new Map<string, number>();
  let windowEnds = 0;
  let spent = 0;

  function newWindow(ends: number): void {
    windowEnds = ends;
    spent = 0;
    spentBy.clear();
  }

  function mayAsk(known: boolean, visitor: string): boolean {
    if (known) return true;
    if (now() >= windowEnds) newWindow(now() + windowMs);
    const own = spentBy.get(visitor) ?? 0;
    if (own >= budget || spent >= totalBudget) return false;
    spentBy.set(visitor, own + 1);
    spent += 1;
    return true;
  }

  function makeRoom(): void {
    if (entries.size < maxEntries) return;
    // A Map keeps the order of writing: the oldest "nobody" leaves, and a company only when there is no other
    const oldest =
      [...entries].find(([, entry]) => entry.answer.kind === "missing")?.[0] ??
      entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }

  function keep(key: string, answer: Entry<T>["answer"], ms: number): void {
    entries.delete(key);
    makeRoom();
    entries.set(key, { answer, until: now() + ms });
  }

  async function askAndKeep(key: string, saved: Entry<T> | undefined): Promise<Answer<T>> {
    const question = options.ask(key).catch((): Answer<T> => ({ kind: "unavailable" }));
    asking.set(key, question);
    const answer = await question;
    // `forget` while it was being asked: this answer may be older than the change, so it is not kept
    if (asking.get(key) !== question) return answer;
    asking.delete(key);
    if (answer.kind === "unavailable") {
      if (saved === undefined) return answer;
      // The last answer stays, and the backend gets a rest before the next question
      keep(key, saved.answer, missingMs);
      return saved.answer;
    }
    keep(key, answer, answer.kind === "found" ? foundMs : missingMs);
    return answer;
  }

  return {
    async get(key, visitor = "") {
      const saved = entries.get(key);
      if (saved !== undefined && now() < saved.until) return saved.answer;
      const running = asking.get(key);
      if (running !== undefined) {
        const answer = await running;
        return answer.kind === "unavailable" && saved !== undefined ? saved.answer : answer;
      }
      if (!mayAsk(saved?.answer.kind === "found", visitor))
        return saved?.answer ?? { kind: "unavailable" };
      return askAndKeep(key, saved);
    },
    forget(key) {
      entries.delete(key);
      asking.delete(key);
    },
    clear() {
      entries.clear();
      asking.clear();
      newWindow(0);
    },
    get size() {
      return entries.size;
    },
  };
}
