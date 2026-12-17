/**
 * The rules of paying (spec 100, sections 4.4 and 4.5). Pure: the checkout and the return page draw what these functions
 * say, so what each answer of the backend means is written once and tested once.
 *
 * The web follows the FLOW the backend names (`direct`, `redirect`, `embedded`, `manual`), never the name of a provider
 * in a screen: the only place that knows a provider by name is `provider-adapters.ts`. It never decides that a payment
 * worked: only `status: "succeeded"` from the backend says so.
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
  /** The company it was paid for (none: a personal one). The payments are of the person, who may pay for several. */
  organizationId?: string | null;
  /** The seats the plan has with this payment, only for a price per person. */
  seats?: number | null;
  failureReason: string | null;
  succeededAt: string | null;
}

export type NextActionType =
  "none" | "redirect" | "authenticate" | "embedded" | "manual_instructions";

/** The instructions of a payment made by hand (a bank transfer, SINPE Movil...), as the backend sends them. */
export interface ManualInstructions {
  method: string;
  /** The `PAY-...` reference the customer writes in the transfer. */
  reference: string;
  amount: number;
  currency: string;
  /** The amount as the backend writes it ("7.00 USD"). */
  amountDisplay: string;
  /** Every text of the method (label, phone, account, IBAN, notes...), in the order of the backend. */
  fields: readonly { key: string; value: string }[];
}

/** What the client does next: `type`, and what each type needs. Any other type reads as `other`. */
export interface NextActionView {
  type: NextActionType | "other";
  url: string | null;
  provider: string | null;
  clientSecret: string | null;
  publishableKey: string | null;
  iframeUrl: string | null;
  sdkToken: string | null;
  manual: ManualInstructions | null;
}

const NEXT_ACTIONS: readonly string[] = [
  "none",
  "redirect",
  "authenticate",
  "embedded",
  "manual_instructions",
];

/** The next action as the backend sends it: every field but `type` may be missing (each type brings its own). */
export interface RawNextAction {
  type: string;
  url?: string | null | undefined;
  provider?: string | null | undefined;
  client_secret?: string | null | undefined;
  publishable_key?: string | null | undefined;
  iframe_url?: string | null | undefined;
  sdk_token?: string | null | undefined;
  method?: string | null | undefined;
  reference?: string | null | undefined;
  amount?: number | null | undefined;
  currency?: string | null | undefined;
  amount_display?: string | null | undefined;
  instructions?: Record<string, unknown> | null | undefined;
}

const text = (value: string | null | undefined): string | null =>
  typeof value === "string" && value !== "" ? value : null;

function manualOf(raw: RawNextAction): ManualInstructions | null {
  if (raw.type !== "manual_instructions") return null;
  const reference = text(raw.reference);
  if (reference === null) return null;
  const fields = Object.entries(raw.instructions ?? {}).flatMap(([key, value]) =>
    (typeof value === "string" || typeof value === "number") && String(value) !== ""
      ? [{ key, value: String(value) }]
      : [],
  );
  return {
    method: text(raw.method) ?? "manual",
    reference,
    amount: typeof raw.amount === "number" ? raw.amount : 0,
    currency: text(raw.currency) ?? "",
    amountDisplay: text(raw.amount_display) ?? "",
    fields,
  };
}

export function nextActionOf(raw: RawNextAction | null | undefined): NextActionView {
  const empty = {
    url: null,
    provider: null,
    clientSecret: null,
    publishableKey: null,
    iframeUrl: null,
    sdkToken: null,
    manual: null,
  };
  if (raw === null || raw === undefined) return { type: "none", ...empty };
  const type = NEXT_ACTIONS.includes(raw.type) ? (raw.type as NextActionType) : "other";
  return {
    type,
    url: text(raw.url),
    provider: text(raw.provider),
    clientSecret: text(raw.client_secret),
    publishableKey: text(raw.publishable_key),
    iframeUrl: text(raw.iframe_url),
    sdkToken: text(raw.sdk_token),
    manual: manualOf(raw),
  };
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
 * - `redirect`: go to the page of the provider (hosted checkout, or the 3-D Secure page of the backend).
 * - `authenticate`: 3-D Secure with the SDK of the provider (`client_secret`); `url` is the fallback page.
 * - `embedded`: the provider's own form inside this page (its SDK, or the iframe of the test provider).
 * - `manual`: pay outside the web (a transfer) and upload the receipt.
 * - `unavailable`: the backend asked for something this web cannot use (a redirect with no safe address, an unknown
 *   type). It is never shown as a success.
 * - `failed`: the provider refused; `reason` is the code of the backend.
 * - `unknown`: the result is not known yet. The customer must NOT pay again; the return page keeps asking.
 * - `waiting`: nothing for the customer to do, the result is still on its way (the return page follows it).
 */
export type CheckoutOutcome =
  | { kind: "done"; payment: PaymentView | null }
  | { kind: "refunded"; payment: PaymentView }
  | { kind: "redirect"; url: string; payment: PaymentView }
  | {
      kind: "authenticate";
      payment: PaymentView;
      provider: string;
      clientSecret: string;
      publishableKey: string | null;
      url: string | null;
    }
  | {
      kind: "embedded";
      payment: PaymentView;
      provider: string;
      clientSecret: string | null;
      publishableKey: string | null;
      iframeUrl: string | null;
      sdkToken: string | null;
    }
  | { kind: "manual"; payment: PaymentView; instructions: ManualInstructions }
  | { kind: "unavailable"; method: "other" }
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
  const provider = action.provider ?? payment.provider;
  const url = safeRedirectUrl(action.url);
  switch (action.type) {
    case "redirect":
      // A redirect with no safe address is treated as a method this screen cannot use, never followed
      return url === null
        ? { kind: "unavailable", method: "other" }
        : { kind: "redirect", url, payment };
    case "authenticate":
      if (action.clientSecret !== null)
        return {
          kind: "authenticate",
          payment,
          provider,
          clientSecret: action.clientSecret,
          publishableKey: action.publishableKey,
          url,
        };
      // No secret for an SDK: the page of the provider (or of the backend) does the authentication
      return url === null
        ? { kind: "unavailable", method: "other" }
        : { kind: "redirect", url, payment };
    case "embedded": {
      const iframeUrl = safeRedirectUrl(action.iframeUrl);
      if (action.clientSecret === null && action.sdkToken === null && iframeUrl === null)
        return { kind: "unavailable", method: "other" };
      return {
        kind: "embedded",
        payment,
        provider,
        clientSecret: action.clientSecret,
        publishableKey: action.publishableKey,
        iframeUrl,
        sdkToken: action.sdkToken,
      };
    }
    case "manual_instructions":
      return action.manual === null
        ? { kind: "unavailable", method: "other" }
        : { kind: "manual", payment, instructions: action.manual };
    case "other":
      return { kind: "unavailable", method: "other" };
    case "none":
      return { kind: "waiting", reference: payment.reference };
  }
}

/** The tokens of the fake provider of development (the card the person "types"; real cards never reach this web). */
export const FAKE_TOKENS = [
  "fake_tok_success",
  "fake_tok_3ds",
  "fake_tok_decline",
  "fake_tok_timeout",
  "fake_tok_unreachable",
] as const;
export type FakeToken = (typeof FAKE_TOKENS)[number];
export const isFakeToken = (value: unknown): value is FakeToken =>
  typeof value === "string" && (FAKE_TOKENS as readonly string[]).includes(value);

export const FAKE_PROVIDER = "fake";

/** The ways a payment is started (`flow` of the request). */
export const FLOWS = ["redirect", "direct", "embedded", "manual"] as const;
export type Flow = (typeof FLOWS)[number];
export const isFlow = (value: unknown): value is Flow =>
  typeof value === "string" && (FLOWS as readonly string[]).includes(value);

/** A payment provider the backend has on (`payment_providers` of `GET /plans`). */
export interface ProviderView {
  name: string;
  flows: readonly string[];
  renewsAutomatically: boolean;
  savesCardForTrial: boolean;
  /** What the provider's widget needs (a publishable key...): public by design, never a secret. `null`: nothing. */
  publicConfig: Readonly<Record<string, string>> | null;
}

/** A way to pay the screen can offer: the provider and the flow it is paid with. */
export interface MethodOption {
  provider: string;
  flow: Flow;
  /** Every flow the backend lists for the provider (the test provider offers its test pages from them). */
  flows: readonly string[];
  renewsAutomatically: boolean;
  /** The public values of the provider, to open its widget (only the ones the flow needs; never a secret). */
  publicConfig: Readonly<Record<string, string>> | null;
}

/** Whether the screen may offer the way to pay for the thing it is paying. */
export interface MethodNeeds {
  /** A trial with the card at the start: the provider must save a card without charging it. */
  savesCard: boolean;
  /** It must be paid now (the saved card is tried again soon): a transfer takes days, and both would be charged. */
  atOnce?: boolean;
}

/**
 * The flow the web uses to pay with ONE provider, or `null` when it has none that this web can do. The decision lives in
 * `provider-adapters.ts` (one adapter per provider, in one place); this is the generic part: a flow the backend does not
 * list is never chosen.
 */
export type FlowChooser = (provider: ProviderView, needs: MethodNeeds) => Flow | null;

/** The fake provider shows the selector of test cards; no other provider does, and none when the backend has it off. */
export const offersTestCards = (methods: readonly MethodOption[]): boolean =>
  methods.some((method) => method.provider === FAKE_PROVIDER);
