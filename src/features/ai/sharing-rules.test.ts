import { describe, expect, it } from "vitest";
import {
  drewChart,
  effective,
  listedPeople,
  sameReaders,
  sharePath,
  withNextPage,
  withPerson,
  type SharedRow,
} from "./sharing-rules";

const marco = { id: "u-2", name: "Marco Solís" };
const sofia = { id: "u-3", name: "Sofía Núñez" };
const row = (id: string): SharedRow => ({ id, title: id, owner: null });

describe("who reads a conversation", () => {
  it("chosen people without anybody yet is nobody, so it never stays open by mistake", () => {
    expect(effective({ audience: "people", people: [] }).audience).toBe("none");
    expect(effective({ audience: "people", people: [marco] }).people).toEqual([marco]);
  });

  it("the people chosen before do not go with another audience (the backend refuses them)", () => {
    expect(effective({ audience: "organization", people: [marco] })).toEqual({
      audience: "organization",
      people: [],
    });
    expect(effective({ audience: "none", people: [marco] }).people).toEqual([]);
  });

  it("knows when nothing changes for anybody", () => {
    const none = { audience: "none" as const, people: [] };
    expect(sameReaders(none, { audience: "people", people: [] })).toBe(true);
    const both = { audience: "people" as const, people: [marco, sofia] };
    expect(sameReaders(both, { audience: "people", people: [sofia, marco] })).toBe(true);
    expect(sameReaders(both, { audience: "people", people: [marco] })).toBe(false);
  });

  it("marks and unmarks a person once", () => {
    const both = withPerson([marco], sofia, true);
    expect(both).toEqual([marco, sofia]);
    expect(withPerson(both, marco, true)).toHaveLength(2);
    expect(withPerson(both, marco, false)).toEqual([sofia]);
  });
});

describe("the people to choose from", () => {
  it("always has the chosen ones: first without a search, after who was found with one", () => {
    expect(listedPeople([sofia], [marco, sofia], false)).toEqual([sofia, marco]);
    expect(listedPeople([sofia], [marco], true)).toEqual([marco, sofia]);
    expect(listedPeople([sofia], [], true)).toEqual([sofia]);
    expect(listedPeople([marco], [marco, sofia], true)).toEqual([marco, sofia]);
  });
});

describe("the link of a shared conversation", () => {
  it("opens the chat in its company, whatever company the person is in", () => {
    const url = new URL(sharePath("org-1", "conv-9"), "https://app.example.com");
    expect(url.pathname).toBe("/open");
    expect(url.searchParams.get("company")).toBe("org-1");
    expect(url.searchParams.get("to")).toBe("/ai/chat/conv-9");
  });
});

describe("the conversations shared with me", () => {
  it("adds the next page without repeating one that moved", () => {
    const page = withNextPage(
      { rows: [row("a"), row("b")], total: 3 },
      { rows: [row("b"), row("c")], total: 3 },
    );
    expect(page.rows.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("knows an answer whose chart only its owner sees", () => {
    const tools = [{ name: "report_query", status: "ok" as const }];
    expect(drewChart({ tools, cards: [] })).toBe(true);
    expect(drewChart({ tools, cards: [{}] })).toBe(false);
    expect(drewChart({ tools: [], cards: [] })).toBe(false);
  });
});
