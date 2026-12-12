import { isFailed, isPaid, isRefunded, isSettled } from "./payment-rules";

/**
 * The rules of the page where a hosted checkout sends the customer back (`/billing/return?payment=<reference>`).
 * Pure. The way back is NOT a confirmation: anybody can open that address. The page only believes the backend, which
 * learned the result from the provider (a signed webhook, or reading the payment from the provider).
 */

/** The keys Tilopay adds to the way back after saving a card. Only these are sent on to the backend. */
export const RETURN_KEYS = ["token", "code", "brand", "crd", "last-digits"] as const;
/** Saving a payment method (`/billing/payment-methods?added=`): the same keys, and the expiry and wallet a test provider adds. */
export const METHOD_RETURN_KEYS = [...RETURN_KEYS, "exp_month", "exp_year", "wallet"] as const;
const MAX_VALUE = 200;

type Query = Readonly<Record<string, string | string[] | undefined>>;

/** The Tilopay keys of the address, each as one short text; any other key (and anything long) is dropped. */
export function returnParamsOf(
  query: Query,
  keys: readonly string[] = RETURN_KEYS,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of keys) {
    const raw = query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === "string" && value.length > 0 && value.length <= MAX_VALUE)
      result[key] = value;
  }
  return result;
}

/** A reference as the backend makes it: `PAY-` and then letters and digits. */
export const isReference = (value: unknown): value is string =>
  typeof value === "string" && /^PAY-[A-Z0-9]{4,30}$/.test(value);

/** Milliseconds to wait before asking again: they grow (1 s, 1.6 s, 2.6 s...) up to 8 s, so the wait is gentle. */
export function pollDelayMs(attempt: number): number {
  return Math.min(8000, Math.round(1000 * 1.6 ** Math.max(0, attempt)));
}

/** What the page shows. */
export type ReturnView =
  "waiting" | "success" | "refunded" | "failed" | "retry" | "unknown" | "stillConfirming";

/**
 * The view for the last status read from the backend. A success needs `succeeded` and nothing else is ever shown as one:
 * a payment that was refunded has its own neutral view. `refused`: the provider refused the last try and the payment
 * still waits, so the person may try again in the same payment. `exhausted`: the asking limit was reached.
 */
export function returnViewOf(
  status: string | null,
  exhausted: boolean,
  refused = false,
): ReturnView {
  if (status !== null && isPaid(status)) return "success";
  if (status !== null && isRefunded(status)) return "refunded";
  if (status !== null && isFailed(status)) return "failed";
  if (status === "unknown") return "unknown";
  if (refused && (status === "pending" || status === "requires_action")) return "retry";
  return exhausted ? "stillConfirming" : "waiting";
}

/** Whether to ask again: not after the payment is settled (paid, refunded or failed), and not when no time is left. */
export function shouldPoll(status: string | null, leftMs: number): boolean {
  if (status !== null && isSettled(status)) return false;
  return leftMs > 0;
}

/** An arrival older than this is another visit, not the same one seen again (the longest wait is 10 minutes). */
const SAME_VISIT_MS = 10 * 60_000;

/**
 * How long the return page may keep asking, counted ONCE from the moment the person arrived: the arrival is kept in the
 * tab, so a new render or a reload does not start the count again. Returns the arrival to keep and the time that is left.
 */
export function waitLeftMs(
  arrivedAt: number | null,
  now: number,
  waitSeconds: number,
): { arrivedAt: number; leftMs: number } {
  const start =
    arrivedAt !== null && arrivedAt <= now && now - arrivedAt <= SAME_VISIT_MS ? arrivedAt : now;
  return { arrivedAt: start, leftMs: Math.max(0, waitSeconds * 1000 - (now - start)) };
}
