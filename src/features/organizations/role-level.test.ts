import { describe, expect, it } from "vitest";
import { levelChoices, namesBelow, type RoleInLadder } from "./role-level";

const role = (code: string, level: number): RoleInLadder => ({ code, name: `Name ${code}`, level });
const base = [role("owner", 70), role("admin", 60), role("member", 10)];
const range = { min: 11, max: 59 };

describe("namesBelow", () => {
  it("names the roles under a level, the highest first, and never one at the same level", () => {
    expect(namesBelow([...base, role("support", 30)], 60)).toEqual(["Name support", "Name member"]);
    expect(namesBelow(base, 10)).toEqual([]);
  });
});

describe("levelChoices", () => {
  it("has one place when the company has only the roles of the platform", () => {
    expect(levelChoices(base, range, { code: null, level: 20 })).toEqual([
      { level: 20, below: ["Name member"], same: null },
    ]);
  });

  it("offers a place under and one over each role of the company, from the lowest to the highest", () => {
    const choices = levelChoices([...base, role("support", 30)], range, { code: null, level: 20 });
    expect(choices).toEqual([
      { level: 20, below: ["Name member"], same: null },
      { level: 45, below: ["Name support", "Name member"], same: null },
    ]);
  });

  it("keeps the level of the role that is being edited, which does not count as another role", () => {
    const roles = [...base, role("support", 30), role("sales", 41)];
    const choices = levelChoices(roles, range, { code: "sales", level: 41 });
    expect(choices.map((choice) => choice.level)).toEqual([20, 41]);
    expect(choices[1]?.below).toEqual(["Name support", "Name member"]);
  });

  it("says that a role shares its level with another one", () => {
    const roles = [...base, role("support", 30), role("sales", 30)];
    const choices = levelChoices(roles, range, { code: "sales", level: 30 });
    expect(choices.map((choice) => [choice.level, choice.same])).toEqual([
      [20, null],
      [30, "Name support"],
      [45, null],
    ]);
  });

  it("offers no place where there is no room, nor over the level of the person", () => {
    const roles = [role("me", 31), role("support", 12), role("sales", 11), role("member", 10)];
    const choices = levelChoices(roles, { min: 11, max: 30 }, { code: null, level: 20 });
    expect(choices).toEqual([
      { level: 20, below: ["Name support", "Name sales", "Name member"], same: null },
    ]);
  });
});
