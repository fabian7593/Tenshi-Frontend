import { isFakeToken, isFlow, type Flow } from "./payment-rules";

/**
 * The attempt to pay: ONE `Idempotency-Key` tied to the data it was started with, kept in the tab while no clear answer
 * came back. Pure: the form, the store of the tab and the tests use the same functions.
 */

/**
 * What an attempt to pay sends besides the plan (which the address of the checkout fixes): the way of paying and the
 * coupon. The backend answers the first result only to the same key WITH THE SAME DATA, so the key and these data travel
 * together.
 */
export interface AttemptData {
  /** `null` (and no flow): there was nothing to charge, so no way of paying was asked. */
  provider: string | null;
  flow: Flow | null;
  /** The test card of the fake provider; `null` for every other way. */
  token: string | null;
  /** The coupon sent with the payment; `null` when there is none. */
  coupon: string | null;
}

/** One attempt: its `Idempotency-Key` and the data it was started with. */
export interface Attempt {
  key: string;
  data: AttemptData;
}

/**
 * One `Idempotency-Key` per ATTEMPT, tied to its data. While a first answer is lost (a timeout, a dropped connection, a
 * 5xx, a call that never reached the web) the attempt is kept and repeated EXACTLY (same key, same data, whatever the
 * form says now): the backend then answers the first result instead of charging twice. The new data are used only when
 * there is no attempt to repeat.
 */
export function attemptFor(
  saved: Attempt | null,
  data: AttemptData,
  makeKey: () => string,
): Attempt {
  return saved ?? { key: makeKey(), data };
}

/** What stays of the attempt after the call: itself when no real answer came back, nothing after any answer. */
export function attemptAfter(attempt: Attempt, answer: "answered" | "lost"): Attempt | null {
  return answer === "lost" ? attempt : null;
}

/**
 * Where the attempt of a checkout is kept in the tab: one place per company (`mark`: whom the page was drawn for) and per
 * checkout address (another number of seats is another). An attempt of Acme is never repeated in Globex.
 */
export function attemptSlot(input: {
  mark: string;
  kind: string;
  planCode: string | null;
  priceId: number | null;
  seats?: number | null;
}): string {
  const seats = input.seats == null ? "" : `:${String(input.seats)}`;
  return `tenshi.attempt:${input.mark}:${input.kind}:${input.planCode ?? ""}:${String(input.priceId ?? "")}${seats}`;
}

const KEY_FORMAT = /^[A-Za-z0-9._-]{8,64}$/;
const PROVIDER_FORMAT = /^[a-z0-9_-]{1,30}$/;
/** A coupon code: letters, digits and a few separators, as short as the backend allows. */
export const COUPON_FORMAT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;

/** Reads an attempt kept in the tab; anything that is not exactly an attempt is dropped (the tab may hold anything). */
export function parseAttempt(raw: string | null): Attempt | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { key, data } = value as { key?: unknown; data?: unknown };
  if (typeof key !== "string" || !KEY_FORMAT.test(key)) return null;
  if (typeof data !== "object" || data === null) return null;
  const { provider, flow, token, coupon } = data as Record<string, unknown>;
  const free = provider === null && flow === null && token === null;
  if (!free && (typeof provider !== "string" || !PROVIDER_FORMAT.test(provider))) return null;
  if (!free && !isFlow(flow)) return null;
  if (token !== null && !isFakeToken(token)) return null;
  if (
    coupon !== null &&
    coupon !== undefined &&
    !(typeof coupon === "string" && COUPON_FORMAT.test(coupon))
  )
    return null;
  return {
    key,
    data: {
      provider: free ? null : provider,
      flow: free ? null : flow,
      token,
      coupon: typeof coupon === "string" ? coupon : null,
    },
  };
}

export const serializeAttempt = (attempt: Attempt): string => JSON.stringify(attempt);
