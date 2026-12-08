import "server-only";
import { z } from "zod";
import {
  envelope,
  listEnvelope,
  ok,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { getConfig } from "@/lib/config/server";
import { nextActionOf, type NextActionView, type PaymentView } from "../payment-rules";
import type { SubscriptionView } from "../subscription-rules";
import { subscriptionWire, toSubscriptionView } from "./subscription-wire";

/**
 * The calls that make a payment: buy a plan (or ask for its free trial), pay a change of plan that charges, pay the next
 * period by hand, and follow a payment (`/me/payments`). The backend decides everything: the amount (it comes from the
 * plan, never from the request), whether the person may, and what happens next. Each call that creates a payment
 * carries an `Idempotency-Key` made for the attempt.
 */

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number>;
    idempotencyKey?: string;
    /** A call that moves money waits longer than the others: the backend itself waits for the provider (15 s). */
    pays?: boolean;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  const { pays, ...rest } = options;
  return tenshi().request({
    method,
    path,
    accessToken: session.at,
    schema,
    ...(pays === true ? { timeoutMs: getConfig().apiPaymentTimeoutMs } : {}),
    ...rest,
  });
}

const nextActionWire = z.object({ type: z.string(), url: z.string().nullish() }).loose();

export const paymentWire = z.object({
  id: z.number().int(),
  reference: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
  provider: z.string(),
  purpose: z.string().optional(),
  failure_reason: z.string().nullish(),
  succeeded_at: z.string().nullish(),
  next_action: nextActionWire.optional(),
});
type PaymentWire = z.infer<typeof paymentWire>;

export function toPayment(wire: PaymentWire): PaymentView {
  return {
    id: wire.id,
    reference: wire.reference,
    status: wire.status,
    amount: wire.amount,
    currency: wire.currency,
    provider: wire.provider,
    purpose: wire.purpose ?? "subscription",
    failureReason: wire.failure_reason ?? null,
    succeededAt: wire.succeeded_at ?? null,
  };
}

const answerWire = envelope(
  z.object({
    payment: paymentWire.nullish(),
    next_action: nextActionWire.optional(),
    subscription: subscriptionWire.nullish(),
  }),
);

/** What a call that starts a payment answers: the payment, what to do next, and the subscription it started (if any). */
export interface PaymentAnswer {
  payment: PaymentView | null;
  nextAction: NextActionView;
  subscription: SubscriptionView | null;
}

function toAnswer(data: z.infer<typeof answerWire>["data"]): PaymentAnswer {
  const payment =
    data.payment === null || data.payment === undefined ? null : toPayment(data.payment);
  return {
    payment,
    // The answer carries the next action at the top; the payment repeats it
    nextAction: nextActionOf(data.next_action ?? data.payment?.next_action),
    subscription:
      data.subscription === null || data.subscription === undefined
        ? null
        : toSubscriptionView(data.subscription),
  };
}

/** How the payment is made: the provider, the flow, and (only the fake provider) the token of a test card. */
export interface Method {
  provider: string;
  flow: "redirect" | "direct";
  token: string | null;
}

const methodBody = (method: Method): Record<string, string> => ({
  provider: method.provider,
  flow: method.flow,
  ...(method.token === null ? {} : { payment_method_token: method.token }),
});

/**
 * `POST /me/subscription`: buys a plan, or (with `trial`) asks for its free trial, which with the card at the start is a
 * payment of 0 that saves the card. `trial: true` is sent only when the person asked for the trial: a trial that is not
 * available then answers `409 trial_not_available` and nothing is charged.
 */
export async function subscribe(
  session: SessionData,
  input: { planCode: string; priceId: number; trial: boolean; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const result = await call(session, "POST", "/me/subscription", answerWire, {
    body: {
      plan_code: input.planCode,
      price_id: input.priceId,
      ...(input.trial ? { trial: true } : {}),
      ...methodBody(input.method),
    },
    idempotencyKey,
    pays: true,
  });
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

/** `POST /me/subscription/change`: the change a quote described, paying what the quote says (a prorated charge). */
export async function payChange(
  session: SessionData,
  input: { priceId: number; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/change", answerWire, {
    // A whole number: the contract says `string` here, but the real backend refuses anything that is not an integer
    body: { price_id: input.priceId, ...methodBody(input.method) },
    idempotencyKey,
    pays: true,
  });
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

/** `POST /me/subscription/renew`: pays one more period of the CURRENT subscription (the web sends neither plan nor price). */
export async function renew(
  session: SessionData,
  input: { method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/renew", answerWire, {
    body: methodBody(input.method),
    idempotencyKey,
    pays: true,
  });
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

const detailWire = envelope(paymentWire);

/** `GET /me/payments/{id}`: one payment of mine with its state now. */
export async function getPayment(
  session: SessionData,
  id: number,
): Promise<Result<PaymentView, ApiError>> {
  const result = await call(session, "GET", `/me/payments/${String(id)}`, detailWire, {
    pays: true,
  });
  return result.ok ? ok(toPayment(result.value.data)) : result;
}

/**
 * Finds my payment by its public reference (`PAY-...`), which is what the way back carries. The list searches the text of
 * the reference, so the answer is checked for the exact one. CONTRACT GAP: there is no `GET /me/payments/by_reference/{ref}`.
 */
export async function findPaymentByReference(
  session: SessionData,
  reference: string,
): Promise<Result<PaymentView | null, ApiError>> {
  const result = await call(session, "GET", "/me/payments", listEnvelope(paymentWire), {
    query: { q: reference },
  });
  if (!result.ok) return result;
  const found = result.value.data.find((payment) => payment.reference === reference);
  return ok(found === undefined ? null : toPayment(found));
}

/**
 * `POST /me/payments/{id}/confirm`: reads the payment again from its provider (the return page always asks for it once).
 * Tilopay sends the customer back with the data of the card it saved; they go on as `return` (only the keys the backend
 * reads); with none, the body is empty. The same call twice charges once.
 */
export async function confirmPayment(
  session: SessionData,
  id: number,
  returned: Readonly<Record<string, string>>,
): Promise<Result<PaymentView, ApiError>> {
  const result = await call(session, "POST", `/me/payments/${String(id)}/confirm`, detailWire, {
    body: Object.keys(returned).length === 0 ? {} : { return: returned },
    pays: true,
  });
  return result.ok ? ok(toPayment(result.value.data)) : result;
}
