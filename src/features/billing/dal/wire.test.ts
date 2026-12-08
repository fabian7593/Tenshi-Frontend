import { describe, expect, it } from "vitest";
import { limitPeriodWire } from "./wire";

describe("limitPeriodWire", () => {
  it("reads the periods of the contract, with lifetime kept as total", () => {
    expect(limitPeriodWire.parse("month")).toBe("month");
    expect(limitPeriodWire.parse("total")).toBe("total");
    expect(limitPeriodWire.parse("lifetime")).toBe("total");
  });

  it("refuses a period the contract does not have", () => {
    expect(limitPeriodWire.safeParse("decade").success).toBe(false);
  });
});
