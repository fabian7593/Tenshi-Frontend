import { describe, expect, it } from "vitest";
import type { ChangeQuote } from "./change-rules";
import {
  checkoutHref,
  isFree,
  orderOfOwned,
  orderOfPack,
  orderOfPurchase,
  orderOfRenewal,
  orderOfSeats,
  parseCheckoutRequest,
} from "./checkout-rules";
import type { PlanView, PriceView } from "./plan-rules";
import type { PurchaseQuote } from "./purchase-quote";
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
  ownerCredit: [],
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
  chargedBy: "customer",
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
      taken: { discount: 3000, credit: 2000 },
      downgrade: null,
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
      downgrade: { planName: "Basic", on: "2027-11-27T00:00:00Z" },
    });
  });

  it.each(["provider", "saved_method"] as const)(
    "has nothing to pay when the next period is charged by itself (%s)",
    (chargedBy) => {
      const order = orderOfRenewal(mine(sub({ nextCharge: { ...NEXT, chargedBy } })));
      expect(order).toMatchObject({ amount: 19000, dueNow: null });
    },
  );

  it("a late period whose saved card failed is paid here, and one its provider charges is not", () => {
    const late = (chargedBy: "provider" | "saved_method") =>
      orderOfRenewal(mine(sub({ status: "past_due", nextCharge: { ...NEXT, chargedBy } })))?.dueNow;
    expect(late("saved_method")).toBe(19000);
    expect(late("provider")).toBeNull();
  });

  it("has nothing to renew when the backend says there is no next charge", () => {
    expect(orderOfRenewal(mine(sub({ price: YEARLY })))).toBeNull();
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

  it("keeps the coupon of a purchase in the address, cleaned, and of nothing else", () => {
    const buy = { kind: "buy", plan: "team", price: "5" };
    const request = parseCheckoutRequest({ ...buy, coupon: " save20 " });
    expect(request?.coupon).toBe("SAVE20");
    if (request !== null) expect(checkoutHref(request)).toContain("&coupon=SAVE20");
    expect(parseCheckoutRequest({ ...buy, coupon: "<script>" })?.coupon ?? null).toBeNull();
    expect(parseCheckoutRequest({ kind: "renew", coupon: "SAVE20" })?.coupon ?? null).toBeNull();
  });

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

  const bought: PurchaseQuote = {
    planCode: "team",
    priceId: 5,
    currency: "USD",
    unitAmount: 700,
    seats: 5,
    // Not 5 times 700 on purpose: the web must write the number of the backend, not its own
    subtotal: 3400,
    discount: 400,
    couponCode: "SAVE",
    credit: 1000,
    total: 2000,
    renewsCurrent: false,
    periodStart: "2026-12-17T00:00:00Z",
    periodEnd: "2027-01-17T00:00:00Z",
    trial: null,
  };

  it("a first purchase is the quote of the backend, line by line: nothing is multiplied here", () => {
    const order = orderOfPurchase(plan, team, bought);
    expect(order).toMatchObject({
      kind: "buy",
      amount: 3400,
      dueNow: 2000,
      taken: { discount: 400, coupon: "SAVE", credit: 1000 },
      period: { start: "2026-12-17T00:00:00Z", end: "2027-01-17T00:00:00Z" },
      seats: { count: 5, each: 700 },
    });
    expect(isFree(order, "start")).toBe(false);
    // Only a price that renews is charged again
    expect(order.paidOnce).toBe(false);
    for (const type of ["prepaid", "lifetime"] as const)
      expect(orderOfPurchase(plan, { ...team, type }, bought).paidOnce).toBe(true);
    // A price per company has no seats in its order
    expect(orderOfPurchase(plan, team, { ...bought, seats: null }).seats).toBeNull();
  });

  it("with a free trial still there the order is the trial: 0 today, and the first charge with its day", () => {
    const order = orderOfPurchase(plan, team, {
      ...bought,
      total: 0,
      trial: { days: 14, firstChargeAt: "2026-12-31T00:00:00Z", firstCharge: 2000 },
    });
    expect(order).toMatchObject({
      kind: "trial",
      dueNow: 0,
      trial: { days: 14, chargeOn: "2026-12-31T00:00:00Z", charge: 2000 },
    });
    // The card of a trial is asked only where the project asks for it at the start
    expect(isFree(order, "start")).toBe(false);
    expect(isFree(order, "end")).toBe(true);
  });

  it("a balance that covers it all leaves nothing to pay, so no way of paying is asked", () => {
    const order = orderOfPurchase(plan, team, { ...bought, credit: 3000, total: 0 });
    expect(order).toMatchObject({ kind: "buy", dueNow: 0 });
    expect(isFree(order, "start")).toBe(true);
  });

  it("what was bought a moment ago has nothing to pay", () => {
    const now = mine(sub({ planCode: "team", quantity: 3, price: perPerson }));
    expect(orderOfOwned(now)).toMatchObject({ kind: "buy", dueNow: null, amount: 2100 });
    expect(orderOfOwned(mine(sub({ status: "trialing" })))?.kind).toBe("trial");
    expect(orderOfOwned(mine(null))).toBeNull();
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

  const quoted = { name: "Starter", credits: 500, price: 500, currency: "USD" };

  it("the coupon redeemed is a line of the order, and what is paid is the total of the backend", () => {
    const order = orderOfPack({ ...quoted, discount: 50, couponCode: "WELCOME10", total: 450 });
    expect(order).toMatchObject({
      amount: 500,
      dueNow: 450,
      taken: { discount: 50, credit: 0, coupon: "WELCOME10" },
      paidOnce: true,
    });
  });

  it("the order is the pack the backend sells: its credits, its price and nothing else", () => {
    const order = orderOfPack({ ...quoted, discount: 0, couponCode: null, total: 500 });
    expect(order).toMatchObject({
      kind: "pack",
      planName: "Starter",
      credits: 500,
      amount: 500,
      dueNow: 500,
      currency: "USD",
      interval: null,
      quote: null,
    });
  });
});
