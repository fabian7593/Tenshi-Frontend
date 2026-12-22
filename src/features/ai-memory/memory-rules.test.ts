import { describe, expect, it } from "vitest";
import { canOpen, tabsOf, type SessionContext } from "@/lib/session";
import {
  answerMemoryOf,
  draftOf,
  isFull,
  refusalOf,
  saysSomething,
  storedMemoryOf,
  textProblem,
  type MemoryView,
} from "./memory-rules";
import { aiMemoryNav, canSeeMemory } from "./nav";

const view = (count: number, maxItems = 3): MemoryView => ({
  mode: "explicit",
  active: true,
  person: true,
  company: null,
  chatPrivate: null,
  limits: { maxItems, maxChars: 300 },
  items: Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    text: `Fact ${String(index)}`,
    source: "asked" as const,
    createdAt: "",
    updatedAt: "",
  })),
});

describe("the memory of an answer of the chat", () => {
  it("reads what the backend says and leaves out what it cannot read", () => {
    expect(answerMemoryOf(undefined)).toBeNull();
    expect(answerMemoryOf(null)).toBeNull();
    expect(
      answerMemoryOf({
        active: true,
        used: 2,
        saved: [{ id: 4, text: "Prefers short answers" }, { id: "x", text: 1 }, null],
        refused: "nonsense",
        pending: true,
        credits: -3,
      }),
    ).toEqual({
      active: true,
      saved: [{ id: 4, text: "Prefers short answers" }],
      refused: null,
      asked: null,
      only: false,
      known: false,
      forgotten: null,
      pending: true,
      credits: 0,
    });
    expect(answerMemoryOf({ refused: "sensitive", credits: 2 })?.refused).toBe("sensitive");
  });

  it("says something only when it kept, refused or is still looking", () => {
    const quiet = answerMemoryOf({ active: true, saved: [], refused: null, pending: false });
    expect(saysSomething(quiet)).toBe(false);
    expect(saysSomething(null)).toBe(false);
    expect(saysSomething(answerMemoryOf({ pending: true }))).toBe(true);
    expect(saysSomething(answerMemoryOf({ refused: "rules" }))).toBe(true);
    expect(saysSomething(answerMemoryOf({ saved: [{ id: 1, text: "A" }] }))).toBe(true);
  });

  it("reads the card the answer keeps, also in a conversation opened again", () => {
    const card = (data: Record<string, unknown>) => [
      { kind: "report", data: { query: {} } },
      { kind: "memory", data: { id: null, text: null, known: false, refused: null, ...data } },
    ];
    const kept = card({ id: 7, text: "Likes tea", only: true });
    // Live: the answer says it, and the line does not repeat it
    expect(answerMemoryOf({ saved: [{ id: 7, text: "Likes tea" }] }, kept)).toMatchObject({
      only: true,
      saved: [{ id: 7, text: "Likes tea" }],
    });
    // Opened again: still there, or forgotten since
    expect(storedMemoryOf(kept, [{ id: 7, text: "Likes tea" }])).toMatchObject({
      only: true,
      forgotten: null,
    });
    expect(storedMemoryOf(kept, [])).toMatchObject({ saved: [], forgotten: "Likes tea" });
    // It was already known: it points to another answer, and nobody forgot it
    expect(storedMemoryOf(card({ id: 7, known: true, only: true }), [])?.forgotten).toBeNull();
    // The memory was off: it can still be turned on from there; once kept, the line says so
    const off = card({ text: "Likes tea", refused: "off", only: true });
    expect(storedMemoryOf(off, [])).toMatchObject({ refused: "off", asked: "Likes tea" });
    expect(storedMemoryOf(off, [{ id: 9, text: "Likes tea" }])).toMatchObject({
      refused: null,
      asked: null,
      only: false,
    });
    // An answer without a card: only what it kept, or nothing
    expect(storedMemoryOf([], [{ id: 9, text: "Likes tea" }])?.saved).toHaveLength(1);
    expect(storedMemoryOf(null, [])).toBeNull();
  });

  it("turns the reasons of the backend into ours", () => {
    expect(refusalOf("memory_off")).toBe("off");
    expect(refusalOf("full")).toBe("full");
    expect(refusalOf("sensitive")).toBe("sensitive");
    expect(refusalOf("last_owner")).toBeNull();
    expect(refusalOf(undefined)).toBeNull();
  });
});

describe("writing a memory", () => {
  it("starts from the message, cut at a word when it is long", () => {
    expect(draftOf("  I   prefer\nshort answers  ", 300)).toBe("I prefer short answers");
    expect(draftOf("one two three four five", 12)).toBe("one two");
    // No space in its second half: it is cut where the limit is
    expect(draftOf("abcdefghijklmnop", 10)).toBe("abcdefghij");
  });

  it("refuses an empty text and one over the limit before sending it", () => {
    expect(textProblem("   ", 10)).toBe("required");
    expect(textProblem("x".repeat(11), 10)).toBe("too_long");
    expect(textProblem("  fits  ", 4)).toBeNull();
  });

  it("knows when the memory is full", () => {
    expect(isFull(view(2))).toBe(false);
    expect(isFull(view(3))).toBe(true);
  });
});

describe("the tab of the account", () => {
  const context = (permissions: string[], modules: string[] = ["ai"]) =>
    ({
      tenancy: "multi",
      modules: new Set(modules),
      permissions: new Map(permissions.map((key) => [key, "own"])),
      ui: new Set<string>(),
      organization: { id: "org-1", name: "Acme" },
      role: { systemKey: null, level: 20 },
    }) as unknown as SessionContext;

  it("opens for who holds ai.memory with the module of the AI, and is a tab of the account", () => {
    expect(canOpen(aiMemoryNav, context(["ai.memory"]), "/account/memory")).toBe(true);
    expect(canOpen(aiMemoryNav, context([]), "/account/memory")).toBe(false);
    expect(canOpen(aiMemoryNav, context(["ai.memory"], []), "/account/memory")).toBe(false);
    expect(canSeeMemory(context(["ai.memory"]))).toBe(true);
    expect(canSeeMemory(context([]))).toBe(false);
    expect(canSeeMemory(context(["ai.memory"], []))).toBe(false);
    const tabs = tabsOf(aiMemoryNav, { id: "account.home" }, context(["ai.memory"]));
    expect(tabs.map((tab) => [tab.area, tab.href])).toEqual([["account", "/account/memory"]]);
  });
});
