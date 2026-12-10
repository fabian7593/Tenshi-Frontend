import { describe, expect, it } from "vitest";
import type { PlanView, PriceView } from "./plan-rules";
import {
  clampSeats,
  isSeats,
  MAX_SEATS,
  minSeats,
  oneMoreSeat,
  onlyPerSeat,
  seatsFor,
  seatsFull,
  seatSummaryOf,
  sellsSeats,
  startingSeats,
  totalFor,
  type SeatUse,
} from "./seat-rules";

const price = (patch: Partial<PriceView> = {}): PriceView => ({
  id: 5,
  type: "recurring",
  amount: 700,
  perSeat: true,
  currency: "USD",
  interval: "month",
  intervalCount: 1,
  periodCount: null,
  trialDays: 0,
  status: "active",
  ...patch,
});
const plan = (prices: PriceView[]): PlanView => ({
  id: 1,
  code: "team",
  name: "Team",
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
});
const use = (patch: Partial<SeatUse> = {}): SeatUse => ({
  perSeat: true,
  quantity: 5,
  limit: 5,
  used: 4,
  ...patch,
});

describe("what a price costs for a number of people", () => {
  it("multiplies only a price per person", () => {
    expect(totalFor(price(), 5)).toBe(3500);
    expect(totalFor(price(), 1)).toBe(700);
    expect(totalFor(price({ perSeat: false }), 5)).toBe(700);
  });

  it("sends the seats only with a price per person", () => {
    expect(seatsFor(price(), 5)).toBe(5);
    expect(seatsFor(price({ perSeat: false }), 5)).toBeNull();
    expect(seatsFor(null, 5)).toBeNull();
  });
});

describe("how many can be chosen", () => {
  it("never goes below the people there are, nor below one, nor above what the backend sells", () => {
    expect(minSeats(use({ used: 4 }))).toBe(4);
    expect(minSeats(use({ used: 0 }))).toBe(1);
    expect(minSeats(null)).toBe(1);
    expect(clampSeats(2, 4)).toBe(4);
    expect(clampSeats(7.9, 4)).toBe(7);
    expect(clampSeats(MAX_SEATS + 1)).toBe(MAX_SEATS);
  });

  it("starts at what was chosen before, else at the paid seats, else at the people there are", () => {
    expect(startingSeats(12, use())).toBe(12);
    expect(startingSeats(2, use({ used: 4 }))).toBe(4);
    expect(startingSeats(null, use())).toBe(5);
    expect(startingSeats(null, use({ perSeat: false, quantity: null, used: 3 }))).toBe(3);
    expect(startingSeats(undefined, null)).toBe(1);
  });

  it("reads only a whole number the backend would sell", () => {
    for (const good of [1, 5, MAX_SEATS, null]) expect(isSeats(good)).toBe(true);
    for (const bad of [0, -1, 1.5, MAX_SEATS + 1, "5", undefined]) expect(isSeats(bad)).toBe(false);
  });
});

describe("one more person", () => {
  it("is full when the people reach the limit, and never with no limit", () => {
    expect(seatsFull(use({ used: 4 }))).toBe(false);
    expect(seatsFull(use({ used: 5 }))).toBe(true);
    expect(seatsFull(use({ limit: null, used: 50 }))).toBe(false);
    expect(seatsFull(null)).toBe(false);
  });

  it("asks for one over the paid seats, or over the people when they are more", () => {
    expect(oneMoreSeat(use({ quantity: 5, used: 5 }))).toBe(6);
    expect(oneMoreSeat(use({ quantity: 5, used: 7 }))).toBe(8);
  });
});

describe("the plans that sell seats", () => {
  const company = price({ id: 6, perSeat: false });
  it("draws the control when some price on sale is per person", () => {
    expect(sellsSeats([plan([company]), plan([price()])])).toBe(true);
    expect(sellsSeats([plan([company])])).toBe(false);
    expect(sellsSeats([plan([price({ status: "archived" })])])).toBe(false);
  });

  it("ignores the limit of people of a plan only when every price on sale is per person", () => {
    expect(onlyPerSeat(plan([price()]))).toBe(true);
    expect(onlyPerSeat(plan([price(), company]))).toBe(false);
    expect(onlyPerSeat(plan([]))).toBe(false);
  });
});

describe("the one sentence of a quote", () => {
  const quote = {
    applies: "now" as const,
    chargeNow: 700,
    fromQuantity: 3,
    toQuantity: 5,
  };
  it("says what is paid now, or that nothing is", () => {
    expect(seatSummaryOf(quote)).toEqual({ kind: "moreNow", added: 2 });
    expect(seatSummaryOf({ ...quote, chargeNow: 0 })).toEqual({ kind: "moreFree", added: 2 });
  });

  it("says when fewer seats start: at the end of the period, or now in a trial", () => {
    const less = { ...quote, chargeNow: 0, fromQuantity: 5, toQuantity: 4 };
    expect(seatSummaryOf({ ...less, applies: "period_end" })).toEqual({ kind: "lessLater" });
    expect(seatSummaryOf(less)).toEqual({ kind: "lessNow" });
  });
});
