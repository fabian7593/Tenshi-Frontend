/**
 * The plan a visitor chose on the price page. It travels as `?plan=<code>&price=<id>` (and `&seats=<n>` for a price per
 * person) to the sign-up and waits in a small cookie through the confirmation of the email (which may be opened in
 * another tab, days later), so that the screen that chooses the plan of the subscription can pick it up. Only a code and
 * two numbers: no name, no email, nothing personal. Pure: the cookie itself is written by the sign-up action and read by
 * the pages.
 */

/** A plan code of the backend (`PLAN_CODE`): lower case letters, digits, "_" or "-", at most 50. */
const CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const PRICE_ID = /^[1-9]\d{0,9}$/;

/** Most seats one subscription can have (the backend refuses more). */
export const MAX_SEATS = 100_000;

export interface PlanIntent {
  plan: string;
  /** The price the visitor looked at, when it was one (a free plan has none). */
  price: number | null;
  /** How many people the visitor chose, only for a price per person. */
  seats?: number;
}

/** A number of seats written in an address or a cookie, or `null` when it is not one. */
export function seatsFrom(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value)) return null;
  const seats = Number(value);
  return seats <= MAX_SEATS ? seats : null;
}

/** The intent in the address (`plan`, `price`, `seats`), or `null` when there is none or it is not well formed. */
export function planIntentFrom(plan: unknown, price: unknown, seats?: unknown): PlanIntent | null {
  if (typeof plan !== "string" || !CODE.test(plan)) return null;
  if (typeof price !== "string" || !PRICE_ID.test(price)) return { plan, price: null };
  const people = seatsFrom(seats);
  return { plan, price: Number(price), ...(people === null ? {} : { seats: people }) };
}

/** The cookie value: `code`, `code:price` or `code:price:seats`. */
export const encodeIntent = (intent: PlanIntent): string =>
  intent.price === null
    ? intent.plan
    : intent.seats === undefined
      ? `${intent.plan}:${intent.price}`
      : `${intent.plan}:${intent.price}:${intent.seats}`;

/** The intent of a cookie value; anything that is not exactly what `encodeIntent` writes is ignored. */
export function decodeIntent(value: string | undefined): PlanIntent | null {
  if (value === undefined) return null;
  const [plan, price, seats, extra] = value.split(":");
  if (extra !== undefined || (seats !== undefined && seatsFrom(seats) === null)) return null;
  return planIntentFrom(plan, price, seats);
}

/** The query that carries the intent from one page to the next (empty without one). */
export function intentQuery(intent: PlanIntent | null): string {
  if (intent === null) return "";
  const params = new URLSearchParams({ plan: intent.plan });
  if (intent.price !== null) {
    params.set("price", String(intent.price));
    if (intent.seats !== undefined) params.set("seats", String(intent.seats));
  }
  return `?${params.toString()}`;
}
