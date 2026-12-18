import { describe, expect, it } from "vitest";
import { problemsOf, readBlanks, readKept } from "./text-rules";

const draft = { text: "Answer {{question}}", temperature: null, notes: "" };

describe("the text of a version", () => {
  it("finds the blanks in order, once each", () => {
    expect(
      readBlanks("{{ question }} in {{{language}}}, again {{question}}. {single} {{1no}}"),
    ).toEqual({ names: ["question", "language"], mixed: [] });
  });

  it("notices a blank written in two ways, which the backend refuses", () => {
    expect(readBlanks("{{a}} and {{{a}}}").mixed).toEqual(["a"]);
    expect(problemsOf({ ...draft, text: "{{a}} and {{{a}}}" }, 100, 2)).toEqual(["mixed"]);
  });

  it("says why it cannot be saved", () => {
    expect(problemsOf(draft, 100, 2)).toEqual([]);
    expect(problemsOf({ ...draft, text: " \n" }, 100, 2)).toEqual(["empty"]);
    expect(problemsOf({ ...draft, text: "x".repeat(101) }, 100, 2)).toEqual(["long"]);
    expect(problemsOf({ ...draft, temperature: 3 }, 100, 2)).toEqual(["temperature"]);
  });

  it("reads back what was kept, and ignores anything else", () => {
    expect(readKept(JSON.stringify({ ...draft, temperature: 0.5 }))).toEqual({
      ...draft,
      temperature: 0.5,
    });
    for (const raw of [null, "", "null", "{}", "[]", '{"text":1,"notes":""}'])
      expect(readKept(raw)).toBeNull();
  });
});
