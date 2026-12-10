import type { Price } from "./plans";

/**
 * The math of the price per person, the same as the backend's (billing 3.12, backend 2.1r): a price `per_seat` costs its
 * amount once per seat bought; the seats added in the middle of a period pay only the days that are left, the dates do
 * not move, and less than the smallest charge is not charged. Test-only.
 */

/** `PLANS.MIN_PRORATED_CHARGE` of USD: under fifty cents nothing is charged and the seats are there at once. */
const MIN_CHARGE = 50;
const MAX_SEATS = 100_000;

/** What a period of this price costs: the amount, or the amount once per seat. */
export const totalOf = (price: Pick<Price, "amount" | "per_seat">, seats: number | null): number =>
  price.per_seat ? price.amount * (seats ?? 1) : price.amount;

/** What adding seats costs today: the new total minus the current one, for the part of the period that is left. */
export function addedSeatsCharge(input: {
  currentTotal: number;
  newTotal: number;
  left: number;
  period: number;
}): number {
  const part = (total: number) => Math.floor((total * input.left) / input.period);
  const charge = part(input.newTotal) - part(input.currentTotal);
  return charge < MIN_CHARGE ? 0 : charge;
}

/**
 * The seats a call asks for. A price per person takes a whole number (one when the call says none); a price for the whole
 * company takes none. `undefined`: the call is wrong and the answer is a 400.
 */
export function seatsOf(price: Pick<Price, "per_seat">, value: unknown): number | null | undefined {
  const asked = value === undefined || value === null || value === "" ? null : Number(value);
  if (!price.per_seat) return asked === null ? null : undefined;
  if (asked === null) return 1;
  return Number.isInteger(asked) && asked >= 1 && asked <= MAX_SEATS ? asked : undefined;
}
