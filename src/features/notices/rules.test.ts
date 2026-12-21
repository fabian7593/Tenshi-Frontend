import { describe, expect, it } from "vitest";
import {
  appNoticesOf,
  hiddenOn,
  visibleNotice,
  type NoticeInput,
  type NoticeSubscription,
} from "./rules";

const NOW = new Date("2026-12-08T12:00:00Z");
const DAY = 86_400_000;
const at = (days: number): string => new Date(NOW.getTime() + days * DAY).toISOString();

const sub = (patch: Partial<NoticeSubscription> = {}): NoticeSubscription => ({
  status: "active",
  cancelAtPeriodEnd: false,
  currentPeriodEnd: at(20),
  trialEndsAt: null,
  graceEndsAt: null,
  nextCharge: { chargedBy: "provider" },
  nextRetryAt: null,
  renewalNoticeAt: null,
  complimentary: false,
  ...patch,
});

const input = (patch: Partial<NoticeInput> = {}): NoticeInput => ({
  now: NOW,
  subscription: sub(),
  renewalNoticeDays: 7,
  credits: null,
  payments: [],
  organizationId: "org-1",
  ...patch,
});

const kinds = (value: NoticeInput) => appNoticesOf(value).map((notice) => notice.kind);

describe("the notices of the app", () => {
  it("a healthy subscription has none", () => {
    expect(kinds(input())).toEqual([]);
    expect(kinds(input({ subscription: null }))).toEqual([]);
  });

  it("a payment that failed carries the end of the grace days and cannot be dismissed", () => {
    const [notice] = appNoticesOf(
      input({ subscription: sub({ status: "past_due", graceEndsAt: at(3) }) }),
    );
    expect(notice).toMatchObject({
      kind: "pastDue",
      dismissible: false,
      tone: "danger",
      date: at(3),
    });
  });

  it("offers to pay only what the person pays by hand: a charge made by itself is tried again by itself", () => {
    const late = (chargedBy: string, nextRetryAt: string | null = at(1)) =>
      appNoticesOf(
        input({
          subscription: sub({ status: "past_due", nextCharge: { chargedBy }, nextRetryAt }),
        }),
      )[0];
    expect(late("customer")?.toPay).toBe(true);
    expect(late("provider")?.toPay).toBeUndefined();
    expect(late("saved_method")?.toPay).toBeUndefined();
    // The last try of the saved card failed: nobody charges it any more
    expect(late("saved_method", null)?.toPay).toBe(true);
    // The coupon or the balance covers it all: there is nothing to warn about
    expect(late("none")).toBeUndefined();
  });

  it("the subscription that ends warns inside the days of billing.renewal_notice_days", () => {
    const ending = (days: number, window: number) =>
      kinds(
        input({
          renewalNoticeDays: window,
          subscription: sub({ cancelAtPeriodEnd: true, currentPeriodEnd: at(days) }),
        }),
      );
    expect(ending(7, 7)).toEqual(["ending"]);
    expect(ending(8, 7)).toEqual([]);
    expect(ending(12, 14)).toEqual(["ending"]);
    expect(ending(-1, 7)).toEqual([]);
  });

  it("a plan the platform gave asks for nothing, not even when it ends", () => {
    const gift = sub({
      complimentary: true,
      nextCharge: { chargedBy: "customer" },
      cancelAtPeriodEnd: true,
      renewalNoticeAt: at(-1),
      currentPeriodEnd: at(2),
    });
    expect(kinds(input({ subscription: gift }))).toEqual([]);
  });

  it("a renewal paid by hand warns once its notice date came", () => {
    const manual = { nextCharge: { chargedBy: "customer" }, currentPeriodEnd: at(5) };
    expect(kinds(input({ subscription: sub({ ...manual, renewalNoticeAt: at(-1) }) }))).toEqual([
      "payDue",
    ]);
    expect(kinds(input({ subscription: sub({ ...manual, renewalNoticeAt: at(1) }) }))).toEqual([]);
  });

  it("the trial warns in its last 3 days", () => {
    const trial = (days: number) =>
      kinds(input({ subscription: sub({ status: "trialing", trialEndsAt: at(days) }) }));
    expect(trial(3)).toEqual(["trialEnding"]);
    expect(trial(2.5)).toEqual(["trialEnding"]);
    expect(trial(4)).toEqual([]);
  });

  it("few credits is what the backend says, and none left is said as such", () => {
    const credits = (available: number, low: boolean) =>
      kinds(input({ credits: { available, total: 500, low } }));
    expect(credits(100, true)).toEqual(["lowCredits"]);
    expect(credits(0, true)).toEqual(["noCredits"]);
    expect(credits(400, false)).toEqual([]);
    // Who never had any is not told that they ran out
    expect(credits(0, false)).toEqual([]);
  });

  it("a manual payment that was decided is news for two weeks", () => {
    const payment = (patch: Record<string, unknown>) => ({
      id: 9,
      organizationId: "org-1",
      flow: "manual",
      status: "succeeded",
      failureReason: null,
      createdAt: at(-2),
      ...patch,
    });
    expect(kinds(input({ payments: [payment({})] }))).toEqual(["paymentApproved"]);
    expect(
      kinds(input({ payments: [payment({ status: "failed", failureReason: "rejected" })] })),
    ).toEqual(["paymentRejected"]);
    expect(kinds(input({ payments: [payment({ createdAt: at(-20) })] }))).toEqual([]);
    // Of another company of the person: it is told there, not here
    expect(kinds(input({ payments: [payment({ organizationId: "org-2" })] }))).toEqual([]);
    expect(
      kinds(input({ organizationId: null, payments: [payment({ organizationId: null })] })),
    ).toEqual(["paymentApproved"]);
    expect(kinds(input({ payments: [payment({ flow: "redirect" })] }))).toEqual([]);
    expect(
      kinds(input({ payments: [payment({ status: "failed", failureReason: "card" })] })),
    ).toEqual([]);
  });

  it("the order of priority: failed payment, renewal, ending, trial, credits, payment decision", () => {
    const all = appNoticesOf(
      input({
        subscription: sub({
          status: "past_due",
          graceEndsAt: at(2),
          cancelAtPeriodEnd: true,
          currentPeriodEnd: at(3),
        }),
        credits: { available: 1, total: 1000, low: true },
        payments: [
          {
            id: 1,
            organizationId: "org-1",
            flow: "manual",
            status: "succeeded",
            failureReason: null,
            createdAt: at(-1),
          },
        ],
      }),
    );
    expect(all.map((notice) => notice.kind)).toEqual([
      "pastDue",
      "ending",
      "lowCredits",
      "paymentApproved",
    ]);
  });

  it("a canceled or expired subscription says nothing", () => {
    expect(
      kinds(input({ subscription: sub({ status: "canceled", cancelAtPeriodEnd: true }) })),
    ).toEqual([]);
    expect(kinds(input({ subscription: sub({ status: "expired" }) }))).toEqual([]);
  });
});

describe("which notice is shown", () => {
  const list = appNoticesOf(
    input({
      subscription: sub({ status: "past_due", graceEndsAt: at(2) }),
      credits: { available: 1, total: 1000, low: true },
    }),
  );

  it("shows the first one, and a dismissed one gives its place to the next", () => {
    expect(visibleNotice(list, new Set())?.kind).toBe("pastDue");
    expect(visibleNotice(list.slice(1), new Set(["lowCredits"]))).toBeNull();
  });

  it("the payment that failed is shown even if its id was dismissed", () => {
    expect(visibleNotice(list, new Set(["pastDue", "lowCredits"]))?.kind).toBe("pastDue");
  });

  it("a page that already says it does not repeat it", () => {
    expect(hiddenOn("pastDue", "/billing")).toBe(true);
    expect(hiddenOn("pastDue", "/billing/plans")).toBe(true);
    expect(hiddenOn("pastDue", "/credits")).toBe(false);
    expect(hiddenOn("lowCredits", "/credits")).toBe(true);
    expect(hiddenOn("lowCredits", "/billing")).toBe(false);
    expect(hiddenOn("paymentApproved", "/billing/payments")).toBe(true);
  });
});
