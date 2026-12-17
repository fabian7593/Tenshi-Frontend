import { describe, expect, it } from "vitest";
import type { PriceView } from "./plan-rules";
import { EMPTY_TERMS, soldTerm, termPercent, termPrices, termsWrong } from "./term-rules";

const month: PriceView = {
  id: 1,
  type: "recurring",
  amount: 1999,
  perSeat: true,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 14,
  status: "active",
};

describe("the discount of paying several months (3.1.27)", () => {
  it("makes the price of 6 months and of a year out of the monthly one, with its people and its trial", () => {
    expect(termPrices({ prices: [month] }, { 6: "10", 12: "25" })).toEqual([
      { ...month, id: 0, amount: 10795, intervalCount: 6 },
      { ...month, id: 0, amount: 17991, interval: "year" },
    ]);
  });

  it("makes nothing without a percent, without a monthly price, or for months that are already sold", () => {
    expect(termPrices({ prices: [month] }, EMPTY_TERMS)).toEqual([]);
    expect(termPrices({ prices: [{ ...month, interval: "week" }] }, { 6: "10", 12: "" })).toEqual(
      [],
    );
    const year = { ...month, id: 2, interval: "year" as const, amount: 19_900 };
    const sold = { prices: [month, year] };
    expect(soldTerm(sold, 12)?.id).toBe(2);
    expect(termPrices(sold, { 6: "", 12: "30" })).toEqual([]);
    // An archived one is not sold any more: it can be made again with another discount
    expect(
      termPrices({ prices: [month, { ...year, status: "archived" }] }, { 6: "", 12: "30" }),
    ).toHaveLength(1);
  });

  it("takes a whole number from 1 to 90", () => {
    expect([termPercent(""), termPercent(" 15 "), termPercent("0"), termPercent("91")]).toEqual([
      null,
      15,
      undefined,
      undefined,
    ]);
    expect([termsWrong(EMPTY_TERMS), termsWrong({ 6: "7.5", 12: "" })]).toEqual([false, true]);
  });
});
