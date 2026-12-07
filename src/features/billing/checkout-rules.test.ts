import { describe, expect, it } from "vitest";
import { orderOfRenewal } from "./checkout-rules";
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
  scheduledChange: null,
  paymentMethod: null,
  price: null,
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
});

describe("orderOfRenewal", () => {
  it("charges the price the subscription is on, not the first price of the plan", () => {
    const order = orderOfRenewal(
      mine(
        sub({
          price: { priceId: 2, amount: 19000, currency: "USD", interval: "year", intervalCount: 1 },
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
