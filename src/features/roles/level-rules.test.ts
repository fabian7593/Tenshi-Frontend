import { describe, expect, it } from "vitest";
import { positionsOf, withCurrent } from "./level-rules";

const roles = [
  { name: "Super admin", level: 100 },
  { name: "Operaciones", level: 80 },
  { name: "Solo lectura", level: 40 },
  { name: "Cliente", level: 10 },
];

describe("the level of a role, chosen by its place", () => {
  it("offers one place under each role below the person, with a level in the middle of the gap", () => {
    expect(positionsOf(roles, 100).map(({ level, above, below }) => [level, above, below])).toEqual(
      [
        [90, null, "Operaciones"],
        [60, "Operaciones", "Solo lectura"],
        [25, "Solo lectura", "Cliente"],
        [5, "Cliente", null],
      ],
    );
  });

  it("never offers a level of the person or above, nor a place without room", () => {
    expect(positionsOf(roles, 80).map((position) => position.level)).toEqual([60, 25, 5]);
    expect(
      positionsOf(
        [
          { name: "A", level: 50 },
          { name: "B", level: 49 },
        ],
        51,
      ).map((p) => p.level),
    ).toEqual([24]);
  });

  it("a role that exists keeps its own level in the place where it is", () => {
    const positions = withCurrent(positionsOf(roles, 100), 73);
    expect(positions.map((position) => position.level)).toEqual([90, 73, 25, 5]);
    expect(withCurrent(positions, undefined)).toHaveLength(4);
  });
});
