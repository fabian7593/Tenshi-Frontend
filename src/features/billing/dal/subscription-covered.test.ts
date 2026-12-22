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
  owner_credit: [] as { currency: string; amount: number }[],
};

describe("the balance of the owner", () => {
  it("is read as it comes, in each currency, and an empty one is no balance", () => {
    const owner_credit = [
      { currency: "USD", amount: 500 },
      { currency: "JPY", amount: 0 },
    ];
    expect(
      toMySubscription(mySubscriptionWire.parse({ ...base, owner_credit })).ownerCredit,
    ).toEqual([{ currency: "USD", amount: 500 }]);
  });
});

describe("a space whose subscription the agency pays", () => {
  it("is covered only when the backend says so (`covered_by_agency: true`)", () => {
    expect(
      toMySubscription(mySubscriptionWire.parse({ ...base, covered_by_agency: true })).covered,
    ).toBe(true);
    expect(
      toMySubscription(mySubscriptionWire.parse({ ...base, covered_by_agency: false })).covered,
    ).toBe(false);
  });

  it("names the agency that pays, for the people of the space too", () => {
    const covered = { ...base, covered_by_agency: true, agency_name: "Agencia Horizonte" };
    expect(toMySubscription(mySubscriptionWire.parse(covered)).coveredBy).toBe("Agencia Horizonte");
    expect(toMySubscription(mySubscriptionWire.parse(base)).coveredBy).toBeNull();
  });

  it("is not covered when the field is missing, as in every company that pays for itself", () => {
    expect(toMySubscription(mySubscriptionWire.parse(base)).covered).toBe(false);
  });
});
