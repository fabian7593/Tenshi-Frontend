import { describe, expect, it } from "vitest";
import { isQuestion, plainLine, QUESTION_MAX, questionOf, usualCost } from "./rules";

describe("what is looked for", () => {
  it("is one line, with no more than the server reads", () => {
    expect(questionOf("  how much \n do we   charge ")).toBe("how much do we charge");
    expect(questionOf("a".repeat(400))).toHaveLength(QUESTION_MAX);
  });

  it("needs three letters, or two characters of Chinese or Japanese", () => {
    expect(isQuestion("pl")).toBe(false);
    expect(isQuestion("pla")).toBe(true);
    expect(isQuestion("退")).toBe(false);
    expect(isQuestion("退货")).toBe(true);
    expect(isQuestion("返品")).toBe(true);
  });
});

describe("the line of a result", () => {
  it("is plain text", () => {
    expect(plainLine("## Returns\n\n**7 days** with the [receipt](https://example.com) `x`")).toBe(
      "Returns 7 days with the receipt x",
    );
  });
});

describe("what a question usually costs", () => {
  const call = (credits: number, over = {}) => ({ purpose: "chat", credits, ok: true, ...over });

  it("is the one in the middle, so one long question does not change it", () => {
    expect(usualCost([call(2), call(90), call(1), call(2), call(3)])).toBe(2);
  });

  it("counts only the questions of the chat that were answered and charged", () => {
    expect(
      usualCost([
        call(9, { purpose: "form:notification.template" }),
        call(8, { ok: false }),
        call(0),
      ]),
    ).toBeNull();
  });
});
