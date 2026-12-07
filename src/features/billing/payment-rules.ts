/**
 * The rules of paying (spec 100, sections 4.4 and 4.5). Pure: the checkout and the return page draw what these functions
 * say, so what each answer of the backend means is written once and tested once.
 *
 * The web follows the FLOW the backend names (`direct`, `redirect`, `embedded`, `manual`), never the name of a provider.
 * It never decides that a payment worked: only `status: "succeeded"` from the backend says so.
 */

export const PAYMENT_STATUSES = [
  "pending",
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "canceled",
  "expired",
  "partially_refunded",
  "refunded",
  "unknown",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** A payment as the web needs it. `status` stays text: a value the web does not know is never read as a success. */
export interface PaymentView {
  id: number;
  /** The public id (`PAY-...`) to show the customer and to come back to. */
  reference: string;
  status: string;
  /** Minor units of the currency (the amount of the payment; 0 for the setup of a trial with a card). */
  amount: number;
  currency: string;
  provider: string;
  /** `subscription`, `renewal`, `change`, `trial_setup`... */
  purpose: string;
  failureReason: string | null;
  succeededAt: string | null;
}

export type NextActionType =
  "none" | "redirect" | "authenticate" | "embedded" | "manual_instructions";

/** What the client does next: `type`, and the address when there is one. Any other type reads as `other`. */
export interface NextActionView {
  type: NextActionType | "other";
  url: string | null;
}

const NEXT_ACTIONS: readonly string[] = [
  "none",
  "redirect",
  "authenticate",
  "embedded",
  "manual_instructions",
];

export function nextActionOf(
  raw: { type: string; url?: string | null } | null | undefined,
): NextActionView {
  if (raw === null || raw === undefined) return { type: "none", url: null };
  const type = NEXT_ACTIONS.includes(raw.type) ? (raw.type as NextActionType) : "other";
  return { type, url: raw.url ?? null };
}

/** Statuses after which the payment will not change by itself. */
const FAILED: readonly string[] = ["failed", "canceled", "expired"];
const REFUNDED: readonly string[] = ["partially_refunded", "refunded"];

/** The only success: the backend says `succeeded`. A refunded payment is NOT one (the money went back). */
export const isPaid = (status: string): boolean => status === "succeeded";
export const isFailed = (status: string): boolean => FAILED.includes(status);
/** Paid and then given back, in whole or in part: it has its own neutral view, never a success. */
export const isRefunded = (status: string): boolean => REFUNDED.includes(status);
/** The payment will not change by itself any more, so there is no reason to ask again. */
export const isSettled = (status: string): boolean =>
  isPaid(status) || isFailed(status) || isRefunded(status);

/**
 * An address the browser may be sent to: https anywhere, or http only on this machine (the fake provider of development).
 * Anything else (a `javascript:` address, a plain http page of another site) is refused.
 */
export function safeRedirectUrl(url: string | null): string | null {
  if (url === null) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol === "https:") return parsed.href;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  return parsed.protocol === "http:" && local ? parsed.href : null;
}

/**
 * What the screen does with an answer that created a payment.
 *
 * - `done`: the backend says it was paid (`succeeded`), or it answered a subscription and no payment (a trial with no
 *   card, a change that charges nothing): then `payment` is `null`.
 * - `refunded`: the payment was paid and given back; neutral, never a success.
 * - `redirect`: go to the page of the provider (hosted checkout).
 * - `unavailable`: the backend asks for something this version of the web cannot do yet (3-D Secure, an embedded form, a
 *   bank transfer): TODO(2c). It is never shown as a success.
 * - `failed`: the provider refused; `reason` is the code of the backend.
 * - `unknown`: the result is not known yet. The customer must NOT pay again; the return page keeps asking.
 * - `waiting`: nothing for the customer to do, the result is still on its way (the return page follows it).
 */
export type CheckoutOutcome =
  | { kind: "done"; payment: PaymentView | null }
  | { kind: "refunded"; payment: PaymentView }
  | { kind: "redirect"; url: string; payment: PaymentView }
  | { kind: "unavailable"; method: "authenticate" | "embedded" | "manual_instructions" | "other" }
  | { kind: "failed"; reason: string | null; payment: PaymentView | null }
  | { kind: "unknown"; reference: string }
  | { kind: "waiting"; reference: string };

export function outcomeOf(
  payment: PaymentView | null,
  action: NextActionView,
  /** The answer carried a subscription: with no payment it means nothing was to be charged. */
  hasSubscription = false,
): CheckoutOutcome {
  if (payment === null)
    return hasSubscription
      ? { kind: "done", payment: null }
      : { kind: "failed", reason: null, payment: null };
  if (isPaid(payment.status)) return { kind: "done", payment };
  if (isRefunded(payment.status)) return { kind: "refunded", payment };
  if (isFailed(payment.status)) return { kind: "failed", reason: payment.failureReason, payment };
  if (payment.status === "unknown") return { kind: "unknown", reference: payment.reference };
  if (action.type === "redirect") {
    const url = safeRedirectUrl(action.url);
    // A redirect with no safe address is treated as a method this screen cannot use, never followed
    return url === null
      ? { kind: "unavailable", method: "other" }
      : { kind: "redirect", url, payment };
  }
  if (
    action.type === "authenticate" ||
    action.type === "embedded" ||
    action.type === "manual_instructions" ||
    action.type === "other"
  )
    return { kind: "unavailable", method: action.type };
  return { kind: "waiting", reference: payment.reference };
}

/** The tokens of the fake provider of development (the card the person "types"; real cards never reach this web). */
export const FAKE_TOKENS = [
  "fake_tok_success",
  "fake_tok_decline",
  "fake_tok_timeout",
  "fake_tok_unreachable",
] as const;
export type FakeToken = (typeof FAKE_TOKENS)[number];
export const isFakeToken = (value: unknown): value is FakeToken =>
  typeof value === "string" && (FAKE_TOKENS as readonly string[]).includes(value);

export const FAKE_PROVIDER = "fake";

/** A payment provider the backend has on (`payment_providers` of `GET /plans`). */
export interface ProviderView {
  name: string;
  flows: readonly string[];
  renewsAutomatically: boolean;
  savesCardForTrial: boolean;
}

/** A way to pay the screen can offer in this phase: the provider and the flow it is paid with. */
export interface MethodOption {
  provider: string;
  flow: "redirect" | "direct";
  renewsAutomatically: boolean;
}

const ORDER = ["stripe", "tilopay", "paypal"];
const rank = (name: string): number => {
  const at = ORDER.indexOf(name);
  return at === -1 ? ORDER.length : at;
};

/**
 * The methods to offer. A provider with a `redirect` flow is paid on its own hosted page (the standard way: the card
 * never touches this web or the backend, which keeps the PCI scope small). The fake provider is also paid `direct` with a
 * test card. A provider that only has `direct` (a token from its own script), `embedded` or `manual` has no way to pay
 * here yet: TODO(2c), so it is not offered (no dead button). Cards first (Stripe, Tilopay), then PayPal, then the rest.
 * A trial with the card at the start needs a provider that can save a card without charging it.
 */
export function methodsOf(
  providers: readonly ProviderView[],
  needs: { savesCard: boolean },
): MethodOption[] {
  return providers
    .filter((provider) => !needs.savesCard || provider.savesCardForTrial)
    .flatMap((provider): MethodOption[] => {
      const flow = provider.flows.includes("redirect")
        ? "redirect"
        : provider.name === FAKE_PROVIDER && provider.flows.includes("direct")
          ? "direct"
          : null;
      return flow === null
        ? []
        : [{ provider: provider.name, flow, renewsAutomatically: provider.renewsAutomatically }];
    })
    .sort((a, b) => rank(a.provider) - rank(b.provider));
}

/** The fake provider shows the selector of test cards; no other provider does, and none when the backend has it off. */
export const offersTestCards = (methods: readonly MethodOption[]): boolean =>
  methods.some((method) => method.provider === FAKE_PROVIDER);

/**
 * What an attempt to pay sends besides the plan (which the address of the checkout fixes): the way of paying. The
 * backend answers the first result only to the same key WITH THE SAME DATA, so the key and these data travel together.
 */
export interface AttemptData {
  provider: string;
  flow: "redirect" | "direct";
  /** The test card of the fake provider; `null` for every other way. */
  token: string | null;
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

/** Where the attempt of a checkout is kept in the tab: one place per checkout address. */
export function attemptSlot(input: {
  kind: string;
  planCode: string | null;
  priceId: number | null;
}): string {
  return `tenshi.attempt:${input.kind}:${input.planCode ?? ""}:${String(input.priceId ?? "")}`;
}

const KEY_FORMAT = /^[A-Za-z0-9._-]{8,64}$/;
const PROVIDER_FORMAT = /^[a-z0-9_-]{1,30}$/;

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
  const { provider, flow, token } = data as Record<string, unknown>;
  if (typeof provider !== "string" || !PROVIDER_FORMAT.test(provider)) return null;
  if (flow !== "redirect" && flow !== "direct") return null;
  if (token !== null && !isFakeToken(token)) return null;
  return { key, data: { provider, flow, token } };
}

export const serializeAttempt = (attempt: Attempt): string => JSON.stringify(attempt);
