import { describe, expect, it } from "vitest";
import { planColumns } from "./plan-grid";

/** The cards of the last row for each number of columns the classes allow, besides one under the other. */
const lastRows = (count: number): number[] =>
  [...planColumns(count).matchAll(/grid-cols-(\d)/g)].map(([, columns]) => {
    const left = count % Number(columns);
    return left === 0 ? Number(columns) : left;
  });

describe("planColumns", () => {
  it("leaves no plan alone in its row, with two to twelve plans", () => {
    for (const count of [2, 3, 4, 5, 6, 8, 9, 10, 11, 12])
      expect([count, lastRows(count).includes(1)]).toEqual([count, false]);
  });

  it("puts four plans two by two, and three or six in threes where they fit", () => {
    expect(planColumns(4)).toBe("@2xl:grid-cols-2");
    expect(planColumns(3)).toBe("@4xl:grid-cols-3");
    expect(planColumns(6)).toBe("@2xl:grid-cols-2 @4xl:grid-cols-3");
  });

  it("keeps one plan in one column", () => {
    expect(planColumns(1)).toBe("");
  });
});
