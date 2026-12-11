import { describe, expect, it, vi } from "vitest";
import { createLookupCache, FOUND_MS, MISSING_MS, type LookupCacheOptions } from "./cache";
import type { Answer } from "./resolve";

const down: Answer<string> = { kind: "unavailable" };
const missing: Answer<string> = { kind: "missing" };
const found = (value: string): Answer<string> => ({ kind: "found", value });

/** A cache over a list of answers per name (the last one repeats), with a clock moved by hand. */
function setup(
  answers: Record<string, Answer<string>[]>,
  options: Partial<LookupCacheOptions<string>> = {},
) {
  const clock = { now: 1_000_000 };
  const ask = vi.fn((key: string) => {
    const list = answers[key] ?? [missing];
    return Promise.resolve((list.length > 1 ? list.shift() : list[0]) ?? missing);
  });
  const cache = createLookupCache<string>({ ask, now: () => clock.now, ...options });
  return { cache, ask, clock };
}

describe("createLookupCache", () => {
  it("keeps a found name 30 seconds and a missing one 5", async () => {
    const { cache, ask, clock } = setup({ a: [found("A")] });
    await cache.get("a");
    await cache.get("b");
    clock.now += MISSING_MS - 1;
    await cache.get("a");
    await cache.get("b");
    expect(ask).toHaveBeenCalledTimes(2);
    clock.now += 1;
    expect(await cache.get("b")).toEqual(missing);
    expect(ask).toHaveBeenCalledTimes(3);
    clock.now += FOUND_MS - MISSING_MS - 1;
    await cache.get("a");
    expect(ask).toHaveBeenCalledTimes(3);
    clock.now += 1;
    expect(await cache.get("a")).toEqual(found("A"));
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it("asks once for many visits at the same time", async () => {
    const { cache, ask } = setup({ a: [found("A")] });
    const all = await Promise.all(Array.from({ length: 20 }, () => cache.get("a")));
    expect(all.every((answer) => answer.kind === "found")).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("keeps the last answer while the backend does not answer, and lets it rest between questions", async () => {
    const { cache, ask, clock } = setup({ a: [found("A"), down] });
    await cache.get("a");
    clock.now += FOUND_MS;
    expect(await cache.get("a")).toEqual(found("A"));
    expect(await cache.get("a")).toEqual(found("A"));
    expect(ask).toHaveBeenCalledTimes(2);
    clock.now += 60 * 60_000;
    expect(await cache.get("a")).toEqual(found("A"));
  });

  it("gives the saved answer to the visits that wait for a question that fails", async () => {
    const { cache, clock } = setup({ a: [found("A"), down] });
    await cache.get("a");
    clock.now += FOUND_MS;
    expect(await Promise.all([cache.get("a"), cache.get("a")])).toEqual([found("A"), found("A")]);
  });

  it("says it does not know when the backend never answered, and does not keep that", async () => {
    const { cache, ask } = setup({ a: [down, found("A")] });
    expect(await cache.get("a")).toEqual(down);
    expect(await cache.get("a")).toEqual(found("A"));
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("takes a question that throws as no answer", async () => {
    const cache = createLookupCache<string>({ ask: () => Promise.reject(new Error("boom")) });
    expect(await cache.get("a")).toEqual(down);
  });

  it("forgets a name that stopped being a company at its next question", async () => {
    const { cache, clock } = setup({ a: [found("A"), missing] });
    await cache.get("a");
    clock.now += FOUND_MS;
    expect(await cache.get("a")).toEqual(missing);
  });

  it("asks again at once after forget, also when a question was on its way", async () => {
    const { cache, ask } = setup({ a: [missing, found("A")] });
    await cache.get("a");
    cache.forget("a");
    expect(await cache.get("a")).toEqual(found("A"));

    let answer: (value: Answer<string>) => void = () => undefined;
    const slow = createLookupCache<string>({
      ask: vi
        .fn<(key: string) => Promise<Answer<string>>>()
        .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
        .mockResolvedValue(found("new")),
    });
    const old = slow.get("a");
    slow.forget("a");
    const fresh = slow.get("a");
    answer(missing);
    expect(await old).toEqual(missing);
    expect(await fresh).toEqual(found("new"));
    // The old answer did not replace the new one
    expect(await slow.get("a")).toEqual(found("new"));
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("has a limit of entries, and made-up names never push a company out", async () => {
    const { cache, ask } = setup(
      { a: [found("A")], b: [found("B")] },
      { maxEntries: 3, budget: 1_000 },
    );
    await cache.get("a");
    await cache.get("b");
    for (let index = 0; index < 50; index += 1) await cache.get(`made-up-${index}`);
    expect(cache.size).toBe(3);
    const before = ask.mock.calls.length;
    expect(await cache.get("a")).toEqual(found("A"));
    expect(await cache.get("b")).toEqual(found("B"));
    expect(ask).toHaveBeenCalledTimes(before);
  });

  it("drops the oldest company when every entry is one", async () => {
    const { cache, ask } = setup(
      { a: [found("A")], b: [found("B")], c: [found("C")] },
      { maxEntries: 2 },
    );
    for (const name of ["a", "b", "c"]) await cache.get(name);
    expect(cache.size).toBe(2);
    await cache.get("c");
    expect(ask).toHaveBeenCalledTimes(3);
    await cache.get("a");
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it("spends a budget on unknown names: a thousand of them are not a thousand questions", async () => {
    const { cache, ask, clock } = setup({ a: [found("A")] }, { budget: 10, budgetWindowMs: 5_000 });
    await cache.get("a");
    const answers = [];
    for (let index = 0; index < 1_000; index += 1)
      answers.push(await cache.get(`made-up-${index}`));
    expect(ask).toHaveBeenCalledTimes(10);
    expect(answers.filter((answer) => answer.kind === "unavailable")).toHaveLength(991);
    // A known company is still asked when its answer is old, with the budget spent
    clock.now += 4_999;
    cache.forget("nothing");
    const known = setup({ a: [found("A")] }, { budget: 1, foundMs: 10, budgetWindowMs: 60_000 });
    await known.cache.get("a");
    known.clock.now += 10;
    await known.cache.get("a");
    expect(known.ask).toHaveBeenCalledTimes(2);
    // An old "nobody" stays when there is no budget to ask again
    const spent = setup({}, { budget: 1, budgetWindowMs: 60_000 });
    await spent.cache.get("x");
    spent.clock.now += MISSING_MS;
    expect(await spent.cache.get("x")).toEqual(missing);
    expect(spent.ask).toHaveBeenCalledTimes(1);
    // The next window starts again
    clock.now += 1;
    await cache.get("other");
    expect(ask).toHaveBeenCalledTimes(11);
  });

  it("gives each visitor a budget: the made-up names of one do not close the door to a company that just arrived", async () => {
    const { cache, ask } = setup({ new: [found("New")] }, { budget: 10, totalBudget: 25 });
    for (let index = 0; index < 1_000; index += 1) await cache.get(`made-up-${index}`, "192.0.2.1");
    expect(ask).toHaveBeenCalledTimes(10);
    expect(await cache.get("new", "192.0.2.2")).toEqual(found("New"));
    // And there is a limit for all of them together, whoever has many addresses
    for (let index = 0; index < 100; index += 1)
      await cache.get(`more-${index}`, `198.51.100.${index}`);
    expect(ask).toHaveBeenCalledTimes(25);
  });

  it("starts from nothing after clear", async () => {
    const { cache, ask } = setup({ a: [found("A")] });
    await cache.get("a");
    cache.clear();
    expect(cache.size).toBe(0);
    await cache.get("a");
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
