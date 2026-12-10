import { describe, expect, it } from "vitest";
import type { ChangeQuote } from "./change-rules";
import {
  checkoutHref,
  orderOfPack,
  orderOfPrice,
  orderOfRenewal,
  orderOfSeats,
  parseCheckoutRequest,
} from "./checkout-rules";
import type { PlanView, PriceView } from "./plan-rules";
import type { MySubscription, SubscriptionPriceView, SubscriptionView } from "./subscription-rules";

const sub = (patch: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: 1,
  status: "active",
  planCode: "pro",
  quantity: null,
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
  seats: null,
});

const YEARLY: SubscriptionPriceView = {
  priceId: 2,
  amount: 19000,
  perSeat: false,
  recurring: true,
  total: 19000,
  currency: "USD",
  interval: "year",
  intervalCount: 1,
};

const NEXT = {
  priceId: 2,
  planCode: "pro",
  quantity: null,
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
          price: YEARLY,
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
            quantity: null,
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

describe("the checkout of seats", () => {
  const team: PriceView = {
    id: 5,
    type: "recurring",
    amount: 700,
    perSeat: true,
    currency: "USD",
    interval: "month",
    intervalCount: 1,
    periodCount: null,
    trialDays: 14,
    status: "active",
  };
  const plan = { code: "team", name: "Team", prices: [team] } as unknown as PlanView;
  const perPerson: SubscriptionPriceView = {
    ...YEARLY,
    priceId: 5,
    amount: 700,
    perSeat: true,
    total: 2100,
    interval: "month",
  };
  const quote: ChangeQuote = {
    kind: "upgrade",
    applies: "now",
    inTrial: false,
    fromPriceId: 5,
    toPriceId: 5,
    toPlanCode: "team",
    currency: "USD",
    currentAmount: 2100,
    newAmount: 3500,
    credit: 0,
    chargeNow: 700,
    leftoverCredit: 0,
    fromQuantity: 3,
    toQuantity: 5,
    addedSeatsUntil: "2027-01-01T00:00:00Z",
    effectiveAt: "2026-12-17T00:00:00Z",
    newPeriodStart: "2026-12-01T00:00:00Z",
    newPeriodEnd: "2027-01-01T00:00:00Z",
    over: [],
  };

  it("reads how many, and writes the same address back", () => {
    const request = parseCheckoutRequest({ kind: "buy", plan: "team", price: "5", seats: "5" });
    expect(request).toEqual({ kind: "buy", planCode: "team", priceId: 5, seats: 5 });
    if (request === null) return;
    expect(checkoutHref(request)).toBe("/billing/checkout?kind=buy&plan=team&price=5&seats=5");
    const more = { kind: "seats", seats: "6", from: "invitations" };
    expect(parseCheckoutRequest(more)).toEqual({
      kind: "seats",
      planCode: null,
      priceId: null,
      seats: 6,
      from: "invitations",
    });
    // More seats without a number asks for nothing, and an unknown origin is dropped
    expect(parseCheckoutRequest({ kind: "seats" })).toBeNull();
    expect(parseCheckoutRequest({ kind: "seats", seats: "0" })).toBeNull();
    expect(parseCheckoutRequest({ ...more, from: "https://x" })).not.toHaveProperty("from");
  });

  it("a first purchase is the price of one person times the people", () => {
    const now = new Date("2026-12-17T00:00:00Z");
    expect(orderOfPrice("buy", plan, team, now, 5)).toMatchObject({
      amount: 3500,
      dueNow: 3500,
      seats: { count: 5, each: 700 },
    });
    expect(orderOfPrice("trial", plan, team, now, 5)).toMatchObject({ amount: 3500, dueNow: 0 });
    // A price per company has no seats in its order
    expect(orderOfPrice("buy", plan, { ...team, perSeat: false }, now, 5)).toMatchObject({
      amount: 700,
      seats: null,
    });
  });

  it("more seats cost what the quote says, and keep the plan and the period", () => {
    const current = mine(sub({ planCode: "team", quantity: 3, price: perPerson }));
    expect(orderOfSeats(current, quote)).toMatchObject({
      kind: "seats",
      amount: 3500,
      dueNow: 700,
      seats: { count: 5, each: 700 },
      interval: "month",
    });
    // Without a price per person there are no seats to add
    expect(orderOfSeats(mine(sub({ price: YEARLY })), quote)).toBeNull();
  });

  it("the next period says its seats, and what one costs only when the price stays the same", () => {
    const next = { ...NEXT, priceId: 5, planCode: "team", quantity: 4, amount: 2800, total: 2800 };
    const current = sub({ planCode: "team", quantity: 5, price: perPerson, nextCharge: next });
    expect(orderOfRenewal(mine(current))?.seats).toEqual({ count: 4, each: 700 });
    expect(
      orderOfRenewal(mine({ ...current, nextCharge: { ...next, priceId: 9 } }))?.seats,
    ).toEqual({ count: 4, each: null });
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
