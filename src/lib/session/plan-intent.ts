/**
 * The plan a visitor chose on the price page. It travels as `?plan=<code>&price=<id>` to the sign-up and waits in a
 * small cookie through the confirmation of the email (which may be opened in another tab, days later), so that the
 * screen that chooses the plan of the subscription (phase 2b.2) can pick it up. Only two ids: no name, no email, nothing
 * personal. Pure: the cookie itself is written by the sign-up action and read by the pages.
 */

/** A plan code of the backend (`PLAN_CODE`): lower case letters, digits, "_" or "-", at most 50. */
const CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const PRICE_ID = /^[1-9]\d{0,9}$/;

export interface PlanIntent {
  plan: string;
  /** The price the visitor looked at, when it was one (a free plan has none). */
  price: number | null;
}

/** The intent in the address (`plan` and `price`), or `null` when there is none or it is not well formed. */
export function planIntentFrom(plan: unknown, price: unknown): PlanIntent | null {
  if (typeof plan !== "string" || !CODE.test(plan)) return null;
  if (typeof price === "string" && PRICE_ID.test(price)) return { plan, price: Number(price) };
  return { plan, price: null };
}

/** The cookie value: `code` or `code:price`. */
export const encodeIntent = (intent: PlanIntent): string =>
  intent.price === null ? intent.plan : `${intent.plan}:${intent.price}`;

/** The intent of a cookie value; anything that is not exactly what `encodeIntent` writes is ignored. */
export function decodeIntent(value: string | undefined): PlanIntent | null {
  if (value === undefined) return null;
  const [plan, price, extra] = value.split(":");
  return extra === undefined ? planIntentFrom(plan, price) : null;
}

/** The query that carries the intent from one page to the next (empty without one). */
export function intentQuery(intent: PlanIntent | null): string {
  if (intent === null) return "";
  const params = new URLSearchParams({ plan: intent.plan });
  if (intent.price !== null) params.set("price", String(intent.price));
  return `?${params.toString()}`;
}
