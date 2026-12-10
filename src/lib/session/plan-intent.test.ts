import { describe, expect, it } from "vitest";
import { decodeIntent, encodeIntent, intentQuery, planIntentFrom } from "./plan-intent";

describe("planIntentFrom", () => {
  it("reads a plan code and a price id", () => {
    expect(planIntentFrom("pro", "12")).toEqual({ plan: "pro", price: 12 });
    expect(planIntentFrom("free", undefined)).toEqual({ plan: "free", price: null });
  });

  it("drops a price that is not an id and keeps the plan", () => {
    for (const price of ["0", "-1", "1.5", "abc", "12345678901", ""])
      expect(planIntentFrom("pro", price)).toEqual({ plan: "pro", price: null });
  });

  it("carries how many people, and drops a number that cannot be bought", () => {
    expect(planIntentFrom("team", "5", "3")).toEqual({ plan: "team", price: 5, seats: 3 });
    for (const seats of ["0", "-1", "1.5", "abc", "100001", ""])
      expect(planIntentFrom("team", "5", seats)).toEqual({ plan: "team", price: 5 });
  });

  it("ignores a plan that is not a code", () => {
    for (const plan of [undefined, "", "Pro", "a b", "../x", "<script>", "-x", "a".repeat(51)])
      expect(planIntentFrom(plan, "1")).toBeNull();
  });
});

describe("cookie value", () => {
  it("round-trips", () => {
    for (const intent of [
      { plan: "pro", price: 3 },
      { plan: "free", price: null },
      { plan: "team", price: 5, seats: 12 },
    ])
      expect(decodeIntent(encodeIntent(intent))).toEqual(intent);
  });

  it("ignores anything that is not what is written", () => {
    expect(decodeIntent(undefined)).toBeNull();
    expect(decodeIntent("pro:1:2:3")).toBeNull();
    expect(decodeIntent("pro:1:x")).toBeNull();
    expect(decodeIntent("PRO:1")).toBeNull();
    expect(decodeIntent("")).toBeNull();
  });
});

describe("intentQuery", () => {
  it("carries the choice to the next page", () => {
    expect(intentQuery({ plan: "pro", price: 3 })).toBe("?plan=pro&price=3");
    expect(intentQuery({ plan: "free", price: null })).toBe("?plan=free");
    expect(intentQuery({ plan: "team", price: 5, seats: 4 })).toBe("?plan=team&price=5&seats=4");
    expect(intentQuery(null)).toBe("");
  });
});
