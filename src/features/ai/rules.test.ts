import { describe, expect, it } from "vitest";
import { advancedOf, capTone, exceptionCandidates, readCap, usedShare } from "./rules";

describe("the caps of the company", () => {
  it("reads a cap: empty removes it, 0 is no AI, anything else is not valid", () => {
    expect(readCap("")).toBeNull();
    expect(readCap("  ")).toBeNull();
    expect(readCap("0")).toBe(0);
    expect(readCap("1 500")).toBe(1500);
    expect(readCap("2,000")).toBe(2000);
    expect(readCap("1.500")).toBe(1500);
    expect(readCap("1.5")).toBeUndefined();
    expect(readCap("12,34")).toBeUndefined();
    expect(readCap("-3")).toBeUndefined();
    expect(readCap("1e3")).toBeUndefined();
    expect(readCap("9999999999")).toBeUndefined();
  });

  it("measures how much of a cap is used, and its tone", () => {
    expect(usedShare(500, null)).toBeNull();
    expect(usedShare(500, 1000)).toBe(0.5);
    expect(usedShare(1500, 1000)).toBe(1);
    expect(usedShare(0, 0)).toBe(0);
    expect(usedShare(3, 0)).toBe(1);
    expect(capTone(null)).toBe("ok");
    expect(capTone(0.79)).toBe("ok");
    expect(capTone(0.8)).toBe("near");
    expect(capTone(1)).toBe("full");
  });

  it("offers an exception only to members of a role below mine without one yet", () => {
    const members = [
      { id: "a", roleCode: "sales" },
      { id: "b", roleCode: "admin" },
      { id: "c", roleCode: "sales" },
      { id: "d", roleCode: null },
    ];
    const caps = {
      roles: [{ code: "sales", name: "Sales", level: 30, monthlyCredits: 300 }],
      people: [
        { userId: "c", name: "", email: "", roleCode: "sales", monthlyCredits: 10, used: 0 },
      ],
    };
    expect(exceptionCandidates(members, caps).map((member) => member.id)).toEqual(["a"]);
    expect(exceptionCandidates(members, { roles: null, people: null })).toEqual([]);
  });

  it("finds the advanced level", () => {
    const tiers = [
      { tier: "standard", available: true, reason: null },
      { tier: "advanced", available: false, reason: "not_in_plan" },
    ];
    expect(advancedOf(tiers)).toEqual(tiers[1]);
    expect(advancedOf([])).toBeNull();
  });
});
