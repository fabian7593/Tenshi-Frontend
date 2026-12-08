import { describe, expect, it } from "vitest";
import { mySubscriptionWire, toMySubscription } from "./subscription-wire";

const base = {
  plan: {
    code: "agency",
    name: "Agency",
    price: 9900,
    currency: "USD",
    interval: "month",
    is_default: false,
  },
  subscription: null,
  trial_available: false,
};

describe("a space whose subscription the agency pays", () => {
  it("is covered only when the backend says so (`covered_by_agency: true`)", () => {
    expect(
      toMySubscription(mySubscriptionWire.parse({ ...base, covered_by_agency: true })).covered,
    ).toBe(true);
    expect(
      toMySubscription(mySubscriptionWire.parse({ ...base, covered_by_agency: false })).covered,
    ).toBe(false);
  });

  it("is not covered when the field is missing, as in every company that pays for itself", () => {
    expect(toMySubscription(mySubscriptionWire.parse(base)).covered).toBe(false);
  });
});
