import { describe, expect, it } from "vitest";
import { orderOfPack, orderOfRenewal, parseCheckoutRequest } from "./checkout-rules";
import type { MySubscription, SubscriptionView } from "./subscription-rules";

const sub = (patch: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: 1,
  status: "active",
  planCode: "pro",
  currentPeriodStart: "2026-11-27T00:00:00Z",
  currentPeriodEnd: "2027-11-27T00:00:00Z",
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  pastDueSince: null,
  nextRetryAt: null,
  graceEndsAt: null,
  hasSavedPaymentMethod: false,
  renewsAutomatically: false,
  renewalNoticeAt: null,
  complimentary: false,
  endsAt: null,
  scheduledChange: null,
  paymentMethod: null,
  price: null,
  nextCharge: null,
  ...patch,
});

// The plan shows its FIRST price (monthly, 1900); the subscription is on the yearly one (19000)
const mine = (subscription: SubscriptionView | null): MySubscription => ({
  plan: {
    code: "pro",
    name: "Pro",
    amount: 1900,
    currency: "USD",
    interval: "month",
    isDefault: false,
  },
  subscription,
  trialAvailable: false,
  covered: false,
});

const NEXT = {
  priceId: 2,
  planCode: "pro",
  amount: 19000,
  discount: 0,
  credit: 0,
  total: 19000,
  currency: "USD",
  interval: "year",
  intervalCount: 1,
} as const;

describe("orderOfRenewal", () => {
  it("has nothing to renew on a plan the platform gave", () => {
    expect(orderOfRenewal(mine(sub({ complimentary: true })))).toBeNull();
  });

  it("charges what the backend says the next period costs (`next_charge`), not the first price of the plan", () => {
    const order = orderOfRenewal(
      mine(
        sub({
          price: { priceId: 2, amount: 19000, currency: "USD", interval: "year", intervalCount: 1 },
          nextCharge: NEXT,
        }),
      ),
    );
    expect(order).toMatchObject({
      kind: "renew",
      amount: 19000,
      dueNow: 19000,
      interval: "year",
      intervalCount: 1,
    });
  });

  it("charges the total of the backend, with the coupon and the credit already taken off", () => {
    const order = orderOfRenewal(
      mine(sub({ nextCharge: { ...NEXT, discount: 3000, credit: 2000, total: 14000 } })),
    );
    expect(order).toMatchObject({
      amount: 19000,
      dueNow: 14000,
      renewal: { discount: 3000, credit: 2000, downgrade: null },
    });
  });

  it("names the plan that waits when a downgrade is scheduled, and says when it applies", () => {
    const order = orderOfRenewal(
      mine(
        sub({
          nextCharge: { ...NEXT, planCode: "basic", amount: 900, total: 900, interval: "month" },
          scheduledChange: {
            priceId: 5,
            planCode: "basic",
            planName: "Basic",
            amount: 900,
            currency: "USD",
            interval: "month",
            appliesAt: "2027-11-27T00:00:00Z",
          },
        }),
      ),
    );
    expect(order).toMatchObject({
      planName: "Basic",
      dueNow: 900,
      renewal: { downgrade: { planName: "Basic", on: "2027-11-27T00:00:00Z" } },
    });
  });

  it("has no amount when the subscription carries no price: nothing is invented from the plan", () => {
    const order = orderOfRenewal(mine(sub()));
    expect(order).not.toBeNull();
    expect(order?.dueNow).toBeNull();
    expect(order?.interval).toBeNull();
  });

  it("has nothing to renew without a subscription", () => {
    expect(orderOfRenewal(mine(null))).toBeNull();
  });
});

describe("the checkout of a pack of credits", () => {
  it("reads the pack from `price` and needs no plan", () => {
    expect(parseCheckoutRequest({ kind: "pack", price: "7" })).toEqual({
      kind: "pack",
      planCode: null,
      priceId: 7,
    });
    expect(parseCheckoutRequest({ kind: "pack" })).toBeNull();
    expect(parseCheckoutRequest({ kind: "pack", price: "x" })).toBeNull();
  });

  it("the order is the pack the backend sells: its credits, its price and nothing else", () => {
    const order = orderOfPack({ name: "Starter", credits: 500, price: 500, currency: "USD" });
    expect(order).toMatchObject({
      kind: "pack",
      planName: "Starter",
      credits: 500,
      amount: 500,
      dueNow: 500,
      currency: "USD",
      interval: null,
      quote: null,
      trialDays: 0,
    });
  });
});
