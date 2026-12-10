import { MAX_SEATS } from "@/lib/session/plan-intent";
import type { ChangeQuote } from "./change-rules";
import type { PlanView, PriceView } from "./plan-rules";
import type { SubscriptionPriceView } from "./subscription-rules";

/**
 * Seats paid per person (backend 2.1r). A seat is the place of one person: five seats, five people. The price says what
 * ONE person costs, the customer says how many, and the total is one times the other. Pure: the price page, the screen
 * that chooses the plan, the checkout and the dialog that changes the seats read these functions.
 */

export { MAX_SEATS };

/** How many people the account has and how many fit (`seats` of `GET /me/subscription` and `GET /me/usage`). */
export interface SeatUse {
  /** The plan is paid per person: "buy more seats" instead of "change plan". */
  perSeat: boolean;
  /** The seats paid for; `null` when the plan is not per person. */
  quantity: number | null;
  /** How many people fit; `null`: no limit. */
  limit: number | null;
  /** The active members and the pending invitations. */
  used: number;
}

/** What a browser sent as the seats of a request: a whole number that can be bought, or nothing. */
export const isSeats = (value: unknown): value is number | null =>
  value === null ||
  (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_SEATS);

/** The fewest seats that can be chosen: a place for everybody who is in now, and never less than one. */
export const minSeats = (use: Pick<SeatUse, "used"> | null): number =>
  Math.min(MAX_SEATS, Math.max(1, use?.used ?? 1));

/** A number of seats inside what can be bought. */
export const clampSeats = (seats: number, min = 1): number =>
  Math.min(MAX_SEATS, Math.max(min, Math.floor(seats)));

/**
 * What a price costs for that many people: the PREVIEW of the price screens and of a first purchase, for which the
 * backend has no quote. Every other amount (a change, more seats, the next charge) is the backend's own number.
 */
export const totalFor = (price: Pick<PriceView, "amount" | "perSeat">, seats: number): number =>
  price.perSeat ? price.amount * seats : price.amount;

/** The seats a request has to send: the number chosen for a price per person, nothing for any other price. */
export const seatsFor = (price: Pick<PriceView, "perSeat"> | null, seats: number): number | null =>
  price?.perSeat === true ? seats : null;

/** Some plan on sale is paid per person: the screen draws the control that says how many. */
export const sellsSeats = (plans: readonly PlanView[]): boolean =>
  plans.some((plan) => plan.prices.some((price) => price.perSeat && price.status === "active"));

/** Every price on sale of the plan is per person, so the limit of people written in it does not count. */
export const onlyPerSeat = (plan: Pick<PlanView, "prices">): boolean => {
  const active = plan.prices.filter((price) => price.status === "active");
  return active.length > 0 && active.every((price) => price.perSeat);
};

/** Where the control starts: the number chosen before, else the seats already paid, else the people there are now. */
export function startingSeats(chosen: number | null | undefined, use: SeatUse | null): number {
  const least = minSeats(use);
  return clampSeats(chosen ?? (use?.perSeat === true ? (use.quantity ?? least) : least), least);
}

/** What a person reads when the next one does not fit: the seats there are and, for who pays, what one more costs. */
export interface SeatOfferView {
  use: SeatUse;
  /** The person manages the billing; anybody else is told whom to ask. */
  canManage: boolean;
  /** There is a way to pay here. */
  payable: boolean;
  /** The price the plan is on, and the quote of the backend for one more seat; `null`: there is nothing to buy here. */
  price: SubscriptionPriceView | null;
  quote: ChangeQuote | null;
}

/** The seats to ask for so that ONE more person fits: one over the paid ones, or over the people there are. */
export const oneMoreSeat = (use: SeatUse): number =>
  clampSeats(Math.max(use.quantity ?? 0, use.used) + 1);

/** Everybody who can be in is in: the next person needs one more seat. */
export const seatsFull = (use: SeatUse | null): boolean =>
  use !== null && use.limit !== null && use.used >= use.limit;

/** What the dialog of the seats says about a quote: one sentence, with the numbers of the backend. */
export type SeatSummary =
  /** More seats, paid now for the time left; the billing date does not move. */
  | { kind: "moreNow"; added: number }
  /** More seats with nothing to pay now (too small to charge, or a free trial). */
  | { kind: "moreFree"; added: number }
  /** Fewer seats, at the end of the period. */
  | { kind: "lessLater" }
  /** Fewer seats now (a free trial). */
  | { kind: "lessNow" };

export function seatSummaryOf(
  quote: Pick<ChangeQuote, "applies" | "chargeNow" | "fromQuantity" | "toQuantity">,
): SeatSummary {
  const added = (quote.toQuantity ?? 0) - (quote.fromQuantity ?? 0);
  if (added > 0)
    return quote.chargeNow > 0 ? { kind: "moreNow", added } : { kind: "moreFree", added };
  return quote.applies === "period_end" ? { kind: "lessLater" } : { kind: "lessNow" };
}
