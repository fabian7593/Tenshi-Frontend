import { safeRedirectUrl } from "./payment-rules";

/**
 * The page of the test provider that is drawn in an iframe (`embedded`). It tells this page what the person pressed with
 * `postMessage({ type: "tenshi:fake-payment", payment, status })`. A message is only a HINT to ask the backend again: the
 * web never reads a success from it. These rules say which messages are worth acting on. Pure.
 */

export const FAKE_MESSAGE_TYPE = "tenshi:fake-payment";

/** The origin of the page in the frame (the backend), or `null` when the address is not one the browser may follow. */
export function frameOriginOf(iframeUrl: string | null): string | null {
  const safe = safeRedirectUrl(iframeUrl);
  return safe === null ? null : new URL(safe).origin;
}

/** The id of the payment AT THE PROVIDER that the frame page carries in its address (`?payment=`). */
export function frameProviderPaymentOf(iframeUrl: string): string | null {
  try {
    const id = new URL(iframeUrl).searchParams.get("payment");
    return id !== null && /^[A-Za-z0-9_-]{1,100}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * A message of the frame that is worth acting on: it comes from the origin of the frame (and from nobody else), it has
 * the type of the test provider, and it speaks of THIS payment. Anything else is ignored.
 */
export function frameMessageIsOurs(
  message: { origin: string; data: unknown },
  iframeUrl: string,
): boolean {
  const origin = frameOriginOf(iframeUrl);
  if (origin === null || message.origin !== origin) return false;
  if (typeof message.data !== "object" || message.data === null) return false;
  const { type, payment } = message.data as { type?: unknown; payment?: unknown };
  if (type !== FAKE_MESSAGE_TYPE || typeof payment !== "string") return false;
  const expected = frameProviderPaymentOf(iframeUrl);
  return expected !== null && payment === expected;
}

/** Where the checkout comes back to after a payment inside the page: the same page the hosted checkouts use. */
export const returnPathOf = (reference: string): string =>
  `/billing/return?payment=${encodeURIComponent(reference)}`;
