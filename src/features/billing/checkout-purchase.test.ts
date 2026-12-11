import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionData } from "@/lib/session/payload";
import type { CheckoutRequest } from "./checkout-rules";
import type { PlanView } from "./plan-rules";
import type { PurchaseQuote } from "./purchase-quote";
import type { MySubscription, SubscriptionView } from "./subscription-rules";

const mocks = vi.hoisted(() => ({ purchase: vi.fn(), coupon: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./dal/purchase-quote", () => ({ getPurchaseQuote: mocks.purchase }));
vi.mock("./dal/coupons", () => ({ quoteCoupon: mocks.coupon }));
const { loadPurchase } = await import("./checkout-purchase");

const session = { at: "token" } as SessionData;
const plans = [
  {
    code: "team",
    name: "Team",
    prices: [
      {
        id: 5,
        type: "recurring",
        amount: 700,
        perSeat: true,
        status: "active",
        interval: "month",
        intervalCount: 1,
      },
    ],
  },
] as unknown as PlanView[];
const mine = (subscription: Partial<SubscriptionView> | null = null): MySubscription => ({
  plan: {
    code: "team",
    name: "Team",
    amount: 700,
    currency: "USD",
    interval: "month",
    isDefault: false,
  },
  subscription:
    subscription === null
      ? null
      : ({
          status: "active",
          price: null,
          quantity: null,
          complimentary: false,
          currentPeriodStart: "2020-01-01T00:00:00Z",
          currentPeriodEnd: "2020-02-01T00:00:00Z",
          ...subscription,
        } as SubscriptionView),
  trialAvailable: false,
  ownerCredit: [],
  covered: false,
  seats: { used: 4, limit: null, perSeat: true } as unknown as MySubscription["seats"],
});
const buy: CheckoutRequest = { kind: "buy", planCode: "team", priceId: 5, seats: 6 };
const quote = (patch: Partial<PurchaseQuote> = {}) => ({
  ok: true,
  value: {
    planCode: "team",
    priceId: 5,
    currency: "USD",
    unitAmount: 700,
    seats: 6,
    subtotal: 4200,
    discount: 0,
    couponCode: null,
    credit: 0,
    total: 4200,
    renewsCurrent: false,
    periodStart: "2026-12-10T00:00:00Z",
    periodEnd: "2027-01-10T00:00:00Z",
    trial: null,
    ...patch,
  },
});
const refused = (status: number, reason?: string) => ({
  ok: false,
  error: {
    kind: "http",
    status,
    requestId: "r",
    message: null,
    retryAfter: null,
    body: reason === undefined ? null : { status: { http_code: status }, data: { reason } },
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.purchase.mockResolvedValue(quote());
});

describe("the order of a purchase", () => {
  it("is the quote of the backend for these seats", async () => {
    expect(await loadPurchase(session, buy, plans, mine())).toMatchObject({
      order: { kind: "buy", dueNow: 4200, seats: { count: 6, each: 700 } },
      coupon: null,
      couponProblem: null,
    });
    expect(mocks.purchase).toHaveBeenCalledWith(session, {
      planCode: "team",
      priceId: 5,
      seats: 6,
      couponCode: null,
    });
  });

  it("with a coupon of the address, the total already has it and the code goes with the payment", async () => {
    mocks.purchase.mockResolvedValue(quote({ discount: 420, couponCode: "SAVE", total: 3780 }));
    mocks.coupon.mockResolvedValue({ ok: true, value: { code: "SAVE" } });
    const got = await loadPurchase(session, { ...buy, coupon: "SAVE" }, plans, mine());
    expect(got).toMatchObject({ order: { dueNow: 3780 }, coupon: { code: "SAVE" } });
  });

  it("a coupon the backend refuses is left out, with its reason, and the order is still drawn", async () => {
    mocks.purchase.mockResolvedValueOnce(refused(409, "limit_reached")).mockResolvedValue(quote());
    const got = await loadPurchase(session, { ...buy, coupon: "OLD" }, plans, mine());
    expect(got).toMatchObject({
      order: { dueNow: 4200 },
      coupon: null,
      couponProblem: "limit_reached",
    });
  });

  it("a good coupon that takes nothing off this plan says so: the web never shows it as applied", async () => {
    const got = await loadPurchase(session, { ...buy, coupon: "OTHER" }, plans, mine());
    expect(got).toMatchObject({ coupon: null, couponProblem: "not_applicable" });
  });

  it("a trial that is not there any more is never turned into a payment", async () => {
    expect(await loadPurchase(session, { ...buy, kind: "trial" }, plans, mine())).toEqual({
      goTo: "/billing/plans",
    });
  });

  it("who has a live subscription changes plan instead, except right after buying it", async () => {
    expect(await loadPurchase(session, buy, plans, mine({}))).toEqual({ goTo: "/billing/plans" });
    const now = mine({ currentPeriodStart: new Date().toISOString() });
    expect(await loadPurchase(session, buy, plans, now)).toMatchObject({ order: { dueNow: null } });
    expect(mocks.purchase).not.toHaveBeenCalled();
    // A gift of the platform is not bought: any plan takes its place
    expect(
      await loadPurchase(session, buy, plans, mine({ complimentary: true, endsAt: null })),
    ).toHaveProperty("order.dueNow", 4200);
  });

  it("a plan that does not renew is not changed: another one is bought, and the order says what happens to it", async () => {
    const paid = (patch: object, status = "active") =>
      mine({
        status,
        price: { priceId: 1, recurring: false, interval: "month", ...patch },
      } as never);
    const prepaid = await loadPurchase(session, buy, plans, paid({}));
    expect(prepaid).toMatchObject({ order: { dueNow: 4200, takesPlace: "paid" } });
    expect(await loadPurchase(session, buy, plans, paid({ interval: null }))).toMatchObject({
      order: { takesPlace: "forLife" },
    });
    // Nothing of it was paid: nothing is left over
    expect(await loadPurchase(session, buy, plans, paid({}, "trialing"))).toMatchObject({
      order: { takesPlace: "unpaid" },
    });
    // The same price: one more period after this one, so nothing is replaced
    mocks.purchase.mockResolvedValueOnce(quote({ renewsCurrent: true }));
    expect(await loadPurchase(session, buy, plans, paid({}))).toMatchObject({
      order: { takesPlace: null },
    });
    // Bought for life in another tab: the plans say that it is theirs
    mocks.purchase.mockResolvedValueOnce(refused(409, "lifetime_plan"));
    expect(await loadPurchase(session, buy, plans, paid({}))).toEqual({ goTo: "/billing/plans" });
  });

  it("goes back to the plans when the backend refuses, and says it cannot load when it is down", async () => {
    mocks.purchase.mockResolvedValueOnce(refused(409, "plan_over_limit"));
    expect(await loadPurchase(session, buy, plans, mine())).toEqual({ goTo: "/billing/plans" });
    mocks.purchase.mockResolvedValueOnce(refused(503));
    expect(await loadPurchase(session, buy, plans, mine())).toEqual({ failed: true });
    expect(await loadPurchase(session, { ...buy, priceId: 99 }, plans, mine())).toEqual({
      goTo: "/billing/plans",
    });
  });
});
