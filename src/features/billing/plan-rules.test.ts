import { describe, expect, it } from "vitest";
import {
  featuredCode,
  priceFor,
  shapeOf,
  trialNote,
  wayOf,
  waysOf,
  bestSaving,
  monthsOf,
  savingOf,
  type PlanView,
  type PriceView,
} from "./plan-rules";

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
const plan = (code: string, prices: PriceView[] = [], patch: Partial<PlanView> = {}): PlanView => ({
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

describe("the ways of paying", () => {
  const month = price(1);
  const year = price(2, { interval: "year", amount: 19000 });
  const quarter = price(3, { intervalCount: 3, amount: 5100 });
  const prepaid = price(4, { type: "prepaid", periodCount: 3, amount: 4800 });
  const forLife = price(5, { type: "lifetime", interval: null, amount: 39900 });
  const shapes = (...plans: PlanView[]) => waysOf(plans).map((way) => way.shape);
  const monthly = { kind: "every", interval: "month", count: 1 };
  const yearly = { kind: "every", interval: "year", count: 1 };

  it("monthly and yearly, the usual two", () => {
    expect(shapes(plan("pro", [year, month]))).toEqual([monthly, yearly]);
  });

  it("monthly and for life: none of them is hidden", () => {
    const pro = plan("pro", [forLife, month]);
    const ways = waysOf([pro]);
    expect(ways.map((way) => way.shape)).toEqual([monthly, { kind: "once" }]);
    expect(ways.map((way) => priceFor(pro, way.key)?.id)).toEqual([1, 5]);
  });

  it("monthly, every three months and yearly: the two of always first", () => {
    const every3 = { kind: "every", interval: "month", count: 3 };
    expect(shapes(plan("pro", [quarter, year, month]))).toEqual([monthly, yearly, every3]);
  });

  it("puts prepaid after what renews, the shortest first, and for life at the end", () => {
    const half = price(6, { type: "prepaid", periodCount: 6 });
    const week = price(7, { interval: "week" });
    expect(shapes(plan("pro", [forLife, half, prepaid, quarter, week, month]))).toEqual([
      monthly,
      { kind: "every", interval: "week", count: 1 },
      { kind: "every", interval: "month", count: 3 },
      { kind: "prepaid", interval: "month", count: 1, periods: 3 },
      { kind: "prepaid", interval: "month", count: 1, periods: 6 },
      { kind: "once" },
    ]);
  });

  it("no selector when nobody has anything to choose", () => {
    expect(waysOf([])).toEqual([]);
    expect(waysOf([plan("pro", [month])])).toEqual([]);
    expect(waysOf([plan("pro", [prepaid])])).toEqual([]);
    expect(waysOf([plan("a", [month]), plan("b", [year])])).toEqual([]);
    // What is not on sale, and what costs nothing, is no way of paying
    expect(waysOf([plan("a", [month, { ...year, status: "archived" }])])).toEqual([]);
    expect(waysOf([plan("a", [month, { ...year, amount: 0 }])])).toEqual([]);
  });

  it("gathers the ways of every plan as soon as one plan has two", () => {
    const ways = shapes(plan("a", [month, year]), plan("b", [forLife]));
    expect(ways).toEqual([monthly, yearly, { kind: "once" }]);
  });

  it("the same time prepaid is the same way, however it is written", () => {
    const threeMonths = price(8, { type: "prepaid", intervalCount: 3, periodCount: 1 });
    expect(wayOf(threeMonths)).toBe(wayOf(prepaid));
    expect(wayOf(quarter)).not.toBe(wayOf(prepaid));
  });

  it("every active price of a plan is the one of some way", () => {
    const pro = plan("pro", [month, year, quarter, prepaid, forLife]);
    expect(waysOf([pro]).map((way) => priceFor(pro, way.key)?.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("a card without the chosen way shows its own: the first one in the same order", () => {
    expect(priceFor(plan("only-month", [month]), wayOf(year))?.id).toBe(1);
    expect(priceFor(plan("two", [forLife, month]), wayOf(year))?.id).toBe(1);
    expect(priceFor(plan("life", [forLife]), wayOf(month))?.id).toBe(5);
  });

  it("never gives an archived price, and null to a free plan", () => {
    const old = plan("old", [price(9, { status: "archived" })]);
    expect(priceFor(old, wayOf(month))).toBeNull();
    expect(priceFor(plan("free"), wayOf(month))).toBeNull();
  });
});

describe("featuredCode", () => {
  it("marks the middle plan of three", () => {
    expect(featuredCode([plan("free"), plan("pro"), plan("agency")])).toBe("pro");
  });

  it("marks the plan that is not the default of two", () => {
    expect(featuredCode([plan("free", [], { isDefault: true }), plan("pro")])).toBe("pro");
    expect(featuredCode([plan("pro"), plan("free", [], { isDefault: true })])).toBe("pro");
  });

  it("marks none for one, four or no plans", () => {
    expect(featuredCode([])).toBeNull();
    expect(featuredCode([plan("a")])).toBeNull();
    expect(featuredCode([plan("a"), plan("b"), plan("c"), plan("d")])).toBeNull();
  });
});

describe("bestSaving", () => {
  it("is the best saving of paying several months at once", () => {
    const pro = plan("pro", [
      price(1, { amount: 1000 }),
      price(2, { interval: "year", amount: 10000 }),
    ]);
    expect(bestSaving([pro])).toBe(16);
  });

  it("is null when nothing is saved", () => {
    const flat = plan("a", [
      price(1, { amount: 1000 }),
      price(2, { interval: "year", amount: 12000 }),
    ]);
    expect(bestSaving([flat])).toBeNull();
    expect(bestSaving([plan("b", [price(1)])])).toBeNull();
  });

  it("counts every price of two months or more, and says what each month ends up costing (3.1.27)", () => {
    const month = price(1, { amount: 1000 });
    const half = price(2, { intervalCount: 6, amount: 5100 });
    const ahead = price(3, { type: "prepaid", periodCount: 12, amount: 9600 });
    const pro = plan("pro", [month, half, ahead]);
    expect(savingOf(pro, half)).toEqual({ percent: 15, perMonth: 850 });
    expect(savingOf(pro, ahead)).toEqual({ percent: 20, perMonth: 800 });
    expect(savingOf(pro, month)).toBeNull();
    expect(savingOf(pro, null)).toBeNull();
    expect(bestSaving([pro])).toBe(20);
    // Not the same thing: another unit, another currency, or no monthly price to compare with
    expect(savingOf(pro, { ...half, perSeat: true })).toBeNull();
    expect(savingOf(pro, { ...half, currency: "CRC" })).toBeNull();
    expect(savingOf(plan("half", [half]), half)).toBeNull();
    expect([monthsOf(half), monthsOf(price(4, { interval: "week" }))]).toEqual([6, null]);
  });
});

describe("trialNote", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  const trial = price(1, { trialDays: 14 });

  it("says nothing without a trial or without a price", () => {
    expect(trialNote(null, "end", now)).toEqual({ kind: "none" });
    expect(trialNote(price(1), "start", now)).toEqual({ kind: "none" });
  });

  it("starts with no card when the payment method is asked at the end", () => {
    expect(trialNote(trial, "end", now)).toEqual({ kind: "noCard", days: 14 });
  });

  it("asks for the card now and names the first charge when it is asked at the start", () => {
    const note = trialNote(trial, "start", now);
    expect(note).toEqual({ kind: "card", days: 14, chargeOn: new Date("2026-12-15T10:00:00Z") });
  });
});

describe("shapeOf", () => {
  it("tells how the price is paid", () => {
    expect(shapeOf(null)).toEqual({ kind: "free" });
    expect(shapeOf(price(1))).toEqual({ kind: "every", interval: "month", count: 1 });
    expect(shapeOf(price(1, { type: "lifetime", interval: null }))).toEqual({ kind: "once" });
    expect(shapeOf(price(1, { type: "prepaid", interval: "month", periodCount: 6 }))).toEqual({
      kind: "prepaid",
      interval: "month",
      count: 1,
      periods: 6,
    });
  });
});
