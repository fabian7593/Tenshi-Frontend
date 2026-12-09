import { describe, expect, it } from "vitest";
import { limitPeriodWire } from "./wire";

describe("limitPeriodWire", () => {
  it("reads the periods the backend uses for a limit, lifetime included", () => {
    expect(limitPeriodWire.parse("month")).toBe("month");
    expect(limitPeriodWire.parse("lifetime")).toBe("lifetime");
  });

  it("refuses a period the contract does not have", () => {
    expect(limitPeriodWire.safeParse("decade").success).toBe(false);
    // `year` and `total` are not periods of a limit in the backend (its contract still lists them: a finding for the backend)
    expect(limitPeriodWire.safeParse("year").success).toBe(false);
    expect(limitPeriodWire.safeParse("total").success).toBe(false);
  });
});
