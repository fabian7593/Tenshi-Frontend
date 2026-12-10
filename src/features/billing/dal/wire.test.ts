import { describe, expect, it } from "vitest";
import { limitPeriodWire, planWire, toPlanView } from "./wire";

describe("the texts of a plan in other languages", () => {
  const plan = {
    id: 1,
    code: "team",
    name: "Team",
    currency: "USD",
    prices: [],
    features: [],
    limits: [],
    credits: [],
    is_default: false,
  };

  it("come with the plans of the platform", () => {
    const translations = {
      es: { name: "Equipo" },
      ja: { name: "チーム", description: "会社向け" },
    };
    expect(toPlanView(planWire.parse({ ...plan, translations })).translations).toEqual(
      translations,
    );
  });

  it("are none in the public list, where each person already gets their language", () => {
    expect(toPlanView(planWire.parse(plan)).translations).toEqual({});
  });
});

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
