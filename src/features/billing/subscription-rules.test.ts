import { describe, expect, it } from "vitest";
import type { PlanView, PriceView } from "./plan-rules";
import {
  giftOf,
  isCurrentPrice,
  noticesOf,
  offerFor,
  renewalOf,
  stateOf,
  type CurrentPlanView,
  type SubscriptionView,
} from "./subscription-rules";

const NOW = new Date("2026-12-07T12:00:00Z");

const sub = (patch: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: 1,
  status: "active",
  planCode: "pro",
  quantity: null,
  currentPeriodStart: "2026-11-27T00:00:00Z",
  currentPeriodEnd: "2026-12-27T00:00:00Z",
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  pastDueSince: null,
  nextRetryAt: null,
  graceEndsAt: null,
  hasSavedPaymentMethod: true,
  renewsAutomatically: true,
  renewalNoticeAt: null,
  complimentary: false,
  endsAt: null,
  scheduledChange: null,
  paymentMethod: { brand: "Visa", last4: "4242" },
  price: null,
  nextCharge: null,
  ...patch,
});

const price = (id: number, patch: Partial<PriceView> = {}): PriceView => ({
  id,
  type: "recurring",
  amount: 1900,
  perSeat: false,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 0,
  status: "active",
  ...patch,
});
const plan = (code: string, prices: PriceView[], patch: Partial<PlanView> = {}): PlanView => ({
  id: 1,
  code,
  name: code,
  description: null,
  isDefault: false,
  isPublic: true,
  status: "active",
  prices,
  features: [],
  limits: [],
  credits: [],
  activeSubscribers: 0,
  trialSubscribers: 0,
  translations: {},
  ...patch,
});
const current: CurrentPlanView = {
  code: "pro",
  name: "Pro",
  amount: 1900,
  currency: "USD",
  interval: "month",
  isDefault: false,
};

describe("stateOf", () => {
  it("says free with no subscription", () => {
    expect(stateOf(null)).toBe("free");
  });
  it("puts a subscription that is set to end before anything else", () => {
    expect(stateOf(sub({ cancelAtPeriodEnd: true, status: "past_due" }))).toBe("ending");
  });
  it.each([
    ["trialing", "trialing"],
    ["active", "active"],
    ["past_due", "pastDue"],
    ["canceled", "canceled"],
    ["expired", "expired"],
  ] as const)("maps %s to %s", (status, expected) => {
    expect(stateOf(sub({ status }))).toBe(expected);
  });
});

describe("renewalOf", () => {
  it("says it renews by itself with the card the provider told", () => {
    expect(renewalOf(sub())).toEqual({
      kind: "auto",
      on: "2026-12-27T00:00:00Z",
      card: { brand: "Visa", last4: "4242" },
    });
  });
  it("invents no card when the payment method is unknown", () => {
    expect(renewalOf(sub({ paymentMethod: null }))).toEqual({
      kind: "auto",
      on: "2026-12-27T00:00:00Z",
      card: null,
    });
  });
  it("tells the date of the notice to whoever pays by hand", () => {
    expect(
      renewalOf(
        sub({
          renewsAutomatically: false,
          paymentMethod: null,
          renewalNoticeAt: "2026-12-20T00:00:00Z",
        }),
      ),
    ).toEqual({ kind: "manual", on: "2026-12-27T00:00:00Z", noticeAt: "2026-12-20T00:00:00Z" });
  });
  it("says it ends when it is set to end, and when the trial ends", () => {
    expect(renewalOf(sub({ cancelAtPeriodEnd: true }))?.kind).toBe("ends");
    expect(renewalOf(sub({ status: "trialing", trialEndsAt: "2026-12-17T00:00:00Z" }))).toEqual({
      kind: "trialEnds",
      on: "2026-12-17T00:00:00Z",
    });
  });
  it("says nothing without a subscription or when it is over", () => {
    expect(renewalOf(null)).toBeNull();
    expect(renewalOf(sub({ status: "canceled" }))).toBeNull();
    expect(renewalOf(sub({ status: "expired" }))).toBeNull();
  });
});

describe("noticesOf", () => {
  it("has none without a subscription or after it ended", () => {
    expect(noticesOf(null, NOW)).toEqual([]);
    expect(noticesOf(sub({ status: "expired" }), NOW)).toEqual([]);
  });

  it("tells a late payment that is charged by itself apart from one paid by hand", () => {
    const late = {
      status: "past_due",
      pastDueSince: "2026-12-05T00:00:00Z",
      nextRetryAt: "2026-12-08T00:00:00Z",
      graceEndsAt: "2026-12-12T00:00:00Z",
    } as const;
    expect(noticesOf(sub(late), NOW)).toEqual([
      {
        kind: "pastDue",
        byItself: true,
        nextRetryAt: "2026-12-08T00:00:00Z",
        graceEndsAt: "2026-12-12T00:00:00Z",
      },
    ]);
    const [manual] = noticesOf(sub({ ...late, renewsAutomatically: false }), NOW);
    expect(manual).toMatchObject({ kind: "pastDue", byItself: false });
  });

  it("warns that the subscription ends soon, and nothing else after it", () => {
    expect(noticesOf(sub({ cancelAtPeriodEnd: true, status: "trialing" }), NOW)).toEqual([
      { kind: "ending", on: "2026-12-27T00:00:00Z" },
    ]);
  });

  it("warns that the trial ends, in both modes", () => {
    const trial = { status: "trialing", trialEndsAt: "2026-12-17T00:00:00Z" } as const;
    expect(noticesOf(sub(trial), NOW)).toEqual([
      {
        kind: "trialEnding",
        on: "2026-12-17T00:00:00Z",
        card: { brand: "Visa", last4: "4242" },
        saved: true,
      },
    ]);
    const [noCard] = noticesOf(
      sub({
        ...trial,
        hasSavedPaymentMethod: false,
        paymentMethod: null,
        renewsAutomatically: false,
      }),
      NOW,
    );
    expect(noCard).toMatchObject({ kind: "trialEnding", saved: false, card: null });
  });

  it("asks to pay only when the day of the notice came, for whoever pays by hand", () => {
    const manual = { renewsAutomatically: false, paymentMethod: null } as const;
    expect(noticesOf(sub({ ...manual, renewalNoticeAt: "2026-12-20T00:00:00Z" }), NOW)).toEqual([]);
    expect(noticesOf(sub({ ...manual, renewalNoticeAt: "2026-12-06T00:00:00Z" }), NOW)).toEqual([
      { kind: "payDue", on: "2026-12-27T00:00:00Z" },
    ]);
    // By itself: no notice to pay even if a date came
    expect(noticesOf(sub({ renewalNoticeAt: "2026-12-06T00:00:00Z" }), NOW)).toEqual([]);
  });
});

describe("isCurrentPrice", () => {
  it("is the plan with the same amount and interval", () => {
    expect(isCurrentPrice({ code: "pro" }, price(1), current)).toBe(true);
    expect(
      isCurrentPrice({ code: "pro" }, price(2, { interval: "year", amount: 19000 }), current),
    ).toBe(false);
    expect(isCurrentPrice({ code: "agency" }, price(3), current)).toBe(false);
  });
  it("is the free plan when it has no price and the account pays nothing", () => {
    const free: CurrentPlanView = {
      ...current,
      code: "free",
      amount: 0,
      interval: null,
      isDefault: true,
    };
    expect(isCurrentPrice({ code: "free" }, null, free)).toBe(true);
  });
});

describe("giftOf", () => {
  it("is the plan the platform gave, with its end, while it runs", () => {
    expect(giftOf(null)).toBeNull();
    expect(giftOf(sub())).toBeNull();
    expect(giftOf(sub({ complimentary: true }))).toEqual({ until: null });
    const until = "2027-06-30T23:59:59Z";
    expect(giftOf(sub({ complimentary: true, endsAt: until }))).toEqual({ until });
    expect(giftOf(sub({ complimentary: true, status: "canceled" }))).toBeNull();
  });

  it("has no renewal and asks for nothing", () => {
    const gift = sub({
      complimentary: true,
      renewsAutomatically: false,
      cancelAtPeriodEnd: true,
      renewalNoticeAt: "2026-12-01T00:00:00Z",
    });
    expect(renewalOf(gift)).toBeNull();
    expect(noticesOf(gift, NOW)).toEqual([]);
  });
});

describe("offerFor", () => {
  const pro = plan("pro", [price(1, { trialDays: 14 })]);
  const team = plan("agency", [price(3, { amount: 4900 })]);
  const free = plan("free", [], { isDefault: true });
  const base = { trialAvailable: true, trialMode: "end" as const };

  it("sells any price to who has a gift: never a trial, a change nor the way back to the free plan", () => {
    const gift = sub({ complimentary: true });
    const ends = sub({ complimentary: true, endsAt: "2027-06-30T23:59:59Z" });
    const of = (item: PlanView, subscription: SubscriptionView) =>
      offerFor({
        ...base,
        trialAvailable: false,
        plan: item,
        price: item.prices[0] ?? null,
        current,
        subscription,
      });
    expect(of(team, gift)).toEqual({ kind: "buy", trialUsed: false });
    expect(of(free, gift)).toEqual({ kind: "none" });
    // The same plan: nothing to buy while the gift has no end; with an end it can be bought before that day
    expect(of(pro, gift)).toEqual({ kind: "current" });
    expect(of(pro, ends)).toEqual({ kind: "buy", trialUsed: false });
    expect(of(plan("pro", []), ends)).toEqual({ kind: "current" });
  });

  it("marks the plan of the account as the current one", () => {
    expect(
      offerFor({ ...base, plan: pro, price: pro.prices[0] ?? null, current, subscription: sub() }),
    ).toEqual({ kind: "current" });
  });

  it("starts the free trial once: with one click, or through the checkout when it asks for the card", () => {
    const input = { plan: pro, price: pro.prices[0] ?? null, current: null, subscription: null };
    expect(offerFor({ ...base, ...input })).toEqual({ kind: "startTrial", days: 14 });
    expect(offerFor({ ...base, ...input, trialMode: "start" })).toEqual({
      kind: "trialWithCard",
      days: 14,
    });
  });

  it("buys the price when the trial was already used, and says so", () => {
    const input = { plan: pro, price: pro.prices[0] ?? null, current: null, subscription: null };
    expect(offerFor({ ...base, ...input, trialAvailable: false })).toEqual({
      kind: "buy",
      trialUsed: true,
    });
  });

  it("buys a paid price with no trial", () => {
    expect(
      offerFor({
        ...base,
        plan: team,
        price: team.prices[0] ?? null,
        current: null,
        subscription: null,
      }),
    ).toEqual({ kind: "buy", trialUsed: false });
  });

  it("offers a change to another recurring price, and a new purchase when the subscription is over", () => {
    const input = { plan: team, price: team.prices[0] ?? null, current };
    expect(offerFor({ ...base, ...input, subscription: sub() })).toEqual({ kind: "change" });
    expect(offerFor({ ...base, ...input, subscription: sub({ status: "canceled" }) })).toEqual({
      kind: "buy",
      trialUsed: false,
    });
    const lifetime = plan("life", [price(9, { type: "lifetime", interval: null })]);
    expect(
      offerFor({
        ...base,
        plan: lifetime,
        price: lifetime.prices[0] ?? null,
        current,
        subscription: sub(),
      }),
    ).toEqual({ kind: "none" });
  });

  it("shows the free plan as current when the account is on it and has no subscription", () => {
    const onFree: CurrentPlanView = {
      ...current,
      code: "free",
      amount: 0,
      interval: null,
      isDefault: true,
    };
    expect(
      offerFor({ ...base, plan: free, price: null, current: onFree, subscription: null }),
    ).toEqual({
      kind: "current",
    });
  });

  it("makes the free default plan the way back while a subscription runs, and says when once it ends", () => {
    const end = "2026-12-27T00:00:00Z";
    expect(offerFor({ ...base, plan: free, price: null, current, subscription: sub() })).toEqual({
      kind: "backToDefault",
      on: end,
    });
    const zero = price(7, { amount: 0 });
    expect(
      offerFor({
        ...base,
        plan: { ...free, prices: [zero] },
        price: zero,
        current,
        subscription: sub(),
      }),
    ).toEqual({ kind: "backToDefault", on: end });
    expect(
      offerFor({
        ...base,
        plan: free,
        price: null,
        current,
        subscription: sub({ cancelAtPeriodEnd: true }),
      }),
    ).toEqual({ kind: "returning", on: end });
    // After the subscription is over the default plan is not "bought" either
    expect(
      offerFor({
        ...base,
        plan: free,
        price: null,
        current,
        subscription: sub({ status: "expired" }),
      }),
    ).toEqual({ kind: "none" });
  });
});
