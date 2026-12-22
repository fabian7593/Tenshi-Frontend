import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/lib/i18n/languages";
import type { TableState } from "@/lib/table";
import { messagesOf } from "../../../test/render";
import {
  comparedWith,
  daysBetween,
  firstLook,
  isStill,
  keyFromName,
  KNOWN_PROMPTS,
  newBlanks,
  pageOfPrompts,
  PROMPT_KEY,
  promptWords,
  readableKey,
  seenOf,
  sharesOf,
  testable,
  type PromptDetail,
  type PromptLine,
  type PromptVersion,
  type VersionState,
} from "./rules";

const version = (
  number: number,
  state: VersionState = "published",
  over: Partial<PromptVersion> = {},
): PromptVersion => ({
  version: number,
  state,
  fromApp: false,
  text: `text ${String(number)}`,
  blanks: [],
  model: null,
  temperature: null,
  shape: null,
  notes: null,
  at: "2026-12-10T10:00:00.000Z",
  writtenBy: null,
  publishedBy: null,
  ...over,
});
const prompt = (over: Partial<PromptDetail> = {}): PromptDetail => ({
  key: "support.reply",
  description: null,
  active: 4,
  previous: 3,
  test: null,
  changedAt: "2026-12-10T10:00:00.000Z",
  versions: [version(6, "draft"), version(5), version(4), version(3), version(2, "archived")],
  ...over,
});

describe("the prompts of the AI", () => {
  it("takes the identifiers the backend takes", () => {
    for (const key of ["support", "support.reply", "ai.chat.app", "a1.b-2_c"])
      expect(PROMPT_KEY.test(key)).toBe(true);
    for (const key of ["Support", "1a", "a b", "a..b", "a.", "á", "a.b.c.d.e.f.g"])
      expect(PROMPT_KEY.test(key)).toBe(false);
  });

  it("reads an identifier of the project as words, with what the developer wrote about it", () => {
    expect(readableKey("support.first_reply")).toBe("Support first reply");
    expect(promptWords({ key: "support.reply", description: "Answers support" }, String)).toEqual({
      name: "Support reply",
      about: "Answers support",
    });
  });

  it("has a name and an explanation in every language for the prompts that come with Tenshi", () => {
    for (const language of LANGUAGES) {
      const { known } = messagesOf(language).aiPrompts as unknown as {
        known: Record<string, { name?: string; about?: string }>;
      };
      for (const key of KNOWN_PROMPTS) {
        const words = known[key.replaceAll(".", "_")];
        expect(words?.name, `${language} ${key}`).toBeTruthy();
        expect(words?.about, `${language} ${key}`).toBeTruthy();
      }
    }
  });

  it("searches, orders and cuts the list in pages", () => {
    const line = (key: string, name: string, changedAt: string): PromptLine => ({
      ...prompt({ key, changedAt }),
      name,
      about: name === "Chat" ? "Answers people" : "",
    });
    const lines = [
      line("a.one", "Zebra", "2026-12-01T00:00:00.000Z"),
      line("b.two", "Chat", "2026-12-03T00:00:00.000Z"),
      line("c.three", "Águila", "2026-12-02T00:00:00.000Z"),
    ];
    const state: TableState = {
      page: 1,
      size: 2,
      q: "",
      sort: "changed",
      order: "desc",
      filters: {},
      hidden: [],
    };
    const names = (over: Partial<TableState>) =>
      pageOfPrompts(lines, { ...state, ...over }, "es").rows.map((row) => row.name);
    expect(names({})).toEqual(["Chat", "Águila"]);
    expect(names({ page: 2 })).toEqual(["Zebra"]);
    expect(names({ sort: "name", order: "asc" })).toEqual(["Águila", "Chat"]);
    expect(names({ q: "PEOPLE" })).toEqual(["Chat"]);
    expect(names({ q: "c.three" })).toEqual(["Águila"]);
    expect(pageOfPrompts(lines, state, "es").total).toBe(3);
  });

  it("shows first the version on trial, else the draft, else the one that answers", () => {
    expect(firstLook(prompt({ test: { version: 5, percent: 20 } }))?.version).toBe(5);
    expect(firstLook(prompt())?.version).toBe(6);
    expect(firstLook(prompt({ versions: [version(4), version(3)] }))?.version).toBe(4);
    expect(firstLook(prompt({ active: null, versions: [] }))).toBeUndefined();
  });

  it("compares a version with the one that answers, and that one with the one before", () => {
    expect(comparedWith(prompt(), 5)).toBe(4);
    expect(comparedWith(prompt(), 4)).toBe(3);
    expect(comparedWith(prompt({ previous: null }), 4)).toBe(3);
    // Back to the first one: the second is still in the history
    expect(
      comparedWith(prompt({ previous: null, active: 1, versions: [version(2), version(1)] }), 1),
    ).toBe(2);
    expect(comparedWith(prompt({ previous: null, active: 1, versions: [version(1)] }), 1)).toBe(
      null,
    );
  });

  it("tests a draft or a published version, never the active one nor one put away", () => {
    expect(testable(prompt()).map((item) => item.version)).toEqual([6, 5, 3]);
  });

  it("says the part of the people of each version", () => {
    expect(sharesOf(prompt())).toEqual({ active: 100, test: null });
    expect(sharesOf(prompt({ test: { version: 5, percent: 20 } }))).toEqual({
      active: 80,
      test: 20,
    });
    expect(sharesOf(prompt({ test: { version: 5, percent: null } }))).toEqual({
      active: null,
      test: null,
    });
  });

  it("warns only of the blanks the version that answers does not have", () => {
    const active = version(4, "published", { blanks: ["question"] });
    expect(newBlanks(["question", "tone"], active)).toEqual(["tone"]);
    expect(newBlanks(["question"], undefined)).toEqual([]);
  });

  it("notices that somebody else changed which version answers", () => {
    const seen = seenOf(prompt());
    expect(isStill(prompt(), seen)).toBe(true);
    expect(isStill(prompt({ active: 5 }), seen)).toBe(false);
    expect(isStill(prompt({ test: { version: 5, percent: 20 } }), seen)).toBe(false);
  });

  it("counts the days of the calendar", () => {
    expect(daysBetween("2026-12-16", "2026-12-16")).toBe(0);
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
  });
});

describe("keyFromName", () => {
  it("makes the identifier from what a person writes, so nobody has to know its rules", () => {
    expect(keyFromName("Respuesta de atención al cliente")).toBe(
      "respuesta_de_atencion_al_cliente",
    );
    expect(keyFromName("  3 ideas: ¡hoy! ")).toBe("ideas_hoy");
    expect(PROMPT_KEY.test(keyFromName("Résumé des e-mails"))).toBe(true);
    // Nothing that fits: it is written by hand
    expect(keyFromName("サポートの返信")).toBe("");
  });
});
