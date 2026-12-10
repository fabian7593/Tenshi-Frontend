import { describe, expect, it } from "vitest";
import {
  availableIntervals,
  featuredCode,
  priceFor,
  shapeOf,
  trialNote,
  yearlySavingPercent,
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

describe("availableIntervals", () => {
  it("offers the selector only when some plan sells both a monthly and a yearly price", () => {
    const both = [plan("pro", [price(1), price(2, { interval: "year", amount: 19000 })])];
    expect(availableIntervals(both)).toEqual(["month", "year"]);
    expect(availableIntervals([plan("pro", [price(1)])])).toEqual([]);
    expect(availableIntervals([plan("pro", [price(2, { interval: "year" })])])).toEqual([]);
  });

  it("splits monthly and yearly across different plans", () => {
    const split = [plan("a", [price(1)]), plan("b", [price(2, { interval: "year" })])];
    expect(availableIntervals(split)).toEqual(["month", "year"]);
  });

  it("ignores archived prices and every-3-months prices", () => {
    const year = price(2, { interval: "year", status: "archived" });
    expect(availableIntervals([plan("a", [price(1), year])])).toEqual([]);
    const quarterly = price(3, { intervalCount: 3 });
    expect(availableIntervals([plan("a", [quarterly, price(4, { interval: "year" })])])).toEqual(
      [],
    );
  });

  it("is empty without plans", () => {
    expect(availableIntervals([])).toEqual([]);
  });
});

describe("priceFor", () => {
  const month = price(1);
  const year = price(2, { interval: "year", amount: 19000 });
  const lifetime = price(3, { type: "lifetime", interval: null });

  it("gives the price of the chosen interval", () => {
    const pro = plan("pro", [month, year]);
    expect(priceFor(pro, "month")?.id).toBe(1);
    expect(priceFor(pro, "year")?.id).toBe(2);
  });

  it("falls back to a price that does not renew, then to any active price", () => {
    expect(priceFor(plan("life", [month, lifetime]), "year")?.id).toBe(3);
    expect(priceFor(plan("only-month", [month]), "year")?.id).toBe(1);
  });

  it("never gives an archived price, and null to a free plan", () => {
    expect(priceFor(plan("old", [price(9, { status: "archived" })]), "month")).toBeNull();
    expect(priceFor(plan("free"), "month")).toBeNull();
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

describe("yearlySavingPercent", () => {
  it("is the best saving of paying a year at once", () => {
    const pro = plan("pro", [
      price(1, { amount: 1000 }),
      price(2, { interval: "year", amount: 10000 }),
    ]);
    expect(yearlySavingPercent([pro])).toBe(16);
  });

  it("is null when nothing is saved", () => {
    const flat = plan("a", [
      price(1, { amount: 1000 }),
      price(2, { interval: "year", amount: 12000 }),
    ]);
    expect(yearlySavingPercent([flat])).toBeNull();
    expect(yearlySavingPercent([plan("b", [price(1)])])).toBeNull();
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
