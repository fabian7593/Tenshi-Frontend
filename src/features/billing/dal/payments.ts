import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { currentCompanySite } from "@/features/site/server";
import { nextActionOf, type Flow, type NextActionView, type PaymentView } from "../payment-rules";
import type { PaymentDetailView, PaymentRow, ProofView } from "../payment-list-rules";
import type { SubscriptionView } from "../subscription-rules";
import {
  call,
  nextActionWire,
  paymentWire,
  rawAction,
  toPayment,
  type PaymentWire,
} from "./payment-wire";
import { seatsParam } from "./subscription";
import { subscriptionWire, toSubscriptionView } from "./subscription-wire";

/**
 * The calls that make a payment: buy a plan (or ask for its free trial), pay a change of plan that charges, pay the next
 * period by hand, and follow a payment (`/me/payments`). The backend decides everything: the amount (it comes from the
 * plan, never from the request), whether the person may, and what happens next. Each call that creates a payment
 * carries an `Idempotency-Key` made for the attempt.
 */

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
    nextAction: nextActionOf(rawAction(data.next_action ?? data.payment?.next_action)),
    subscription:
      data.subscription === null || data.subscription === undefined
        ? null
        : toSubscriptionView(data.subscription),
  };
}

/** How the payment is made: the provider, the flow, and (only the fake provider) the token of a test card. */
export interface Method {
  provider: string;
  flow: Flow;
  token: string | null;
}

/** `null`: there is nothing to charge (a free trial with no card, or a total of 0), so no way of paying is sent. */
export const methodBody = (method: Method | null): Record<string, string> =>
  method === null
    ? {}
    : {
        provider: method.provider,
        flow: method.flow,
        ...(method.token === null ? {} : { payment_method_token: method.token }),
      };

/**
 * A call that creates a payment, and may send the person to the page of a provider. At the own domain of a company it says
 * so (`return_host`), so the person comes back to the address where their session is. The name is the one the site
 * resolver accepted, never a header; the backend checks again that it opens the company of the session, and a name that
 * does not only means coming back to the main address.
 */
export async function pay(
  session: SessionData,
  path: string,
  body: Record<string, unknown>,
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const site = await currentCompanySite();
  const result = await call(session, "POST", path, answerWire, {
    body: { ...body, ...(site === null ? {} : { return_host: site.host }) },
    idempotencyKey,
    pays: true,
  });
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

/**
 * `POST /me/subscription`: buys a plan, or (with `trial`) asks for its free trial, which with the card at the start is a
 * payment of 0 that saves the card. `trial: true` is sent only when the person asked for the trial: a trial that is not
 * available then answers `409 trial_not_available` and nothing is charged.
 */
export async function subscribe(
  session: SessionData,
  input: {
    planCode: string;
    priceId: number;
    trial: boolean;
    /** How many seats, only for a price per person. */
    seats?: number | null;
    method: Method | null;
    /** A coupon to redeem with this purchase (the same key never redeems it twice). */
    couponCode?: string | null;
  },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  return pay(
    session,
    "/me/subscription",
    {
      plan_code: input.planCode,
      price_id: input.priceId,
      ...seatsParam(input.seats ?? null),
      ...(input.trial ? { trial: true } : {}),
      ...(input.couponCode == null ? {} : { coupon_code: input.couponCode }),
      ...methodBody(input.method),
    },
    idempotencyKey,
  );
}

/** `POST /me/subscription/change`: the change a quote described, paying what the quote says (a prorated charge). */
export async function payChange(
  session: SessionData,
  input: { priceId: number; seats?: number | null; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const body = {
    price_id: input.priceId,
    ...seatsParam(input.seats ?? null),
    ...methodBody(input.method),
  };
  return pay(session, "/me/subscription/change", body, idempotencyKey);
}

/** `POST /me/subscription/seats`: more seats now (`seats` is the TOTAL), paying what the quote says for the time left. */
export async function paySeats(
  session: SessionData,
  input: { seats: number; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const body = { quantity: input.seats, ...methodBody(input.method) };
  return pay(session, "/me/subscription/seats", body, idempotencyKey);
}

/** `POST /me/subscription/renew`: pays one more period of the CURRENT subscription (the web sends neither plan nor price). */
export async function renew(
  session: SessionData,
  method: Method | null,
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  return pay(session, "/me/subscription/renew", methodBody(method), idempotencyKey);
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

const proofWire = z.object({
  id: z.number().int(),
  file_name: z.string(),
  content_type: z.string(),
  size: z.number().int(),
  status: z.string(),
  review_note: z.string().nullish(),
  created_date: z.string().nullish(),
});

/** Inside a payment, the receipt may come without its state. */
const listedProofWire = proofWire.partial({ status: true });

const toProof = (wire: z.infer<typeof listedProofWire>): ProofView => ({
  id: wire.id,
  fileName: wire.file_name,
  contentType: wire.content_type,
  size: wire.size,
  status: wire.status ?? "pending",
  reviewNote: wire.review_note ?? null,
  createdAt: wire.created_date ?? null,
});

const rowWire = paymentWire;
const detailFullWire = envelope(paymentWire.extend({ proofs: z.array(listedProofWire).nullish() }));

const toRow = (wire: PaymentWire): PaymentRow => ({
  ...toPayment(wire),
  flow: wire.flow ?? null,
  amountRefunded: wire.amount_refunded ?? 0,
  createdAt: wire.created_date ?? null,
  planCode: wire.plan_code ?? null,
});

/** `GET /me/payments`: one page of my payments (the organization's in multi mode), searched and sorted by the backend. */
export async function listMyPayments(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: PaymentRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/me/payments", listEnvelope(rowWire), { query });
  if (!result.ok) return result;
  return ok({
    rows: result.value.data.map(toRow),
    total: result.value.pagination?.total ?? result.value.data.length,
  });
}

/** `GET /me/payments/{id}`: one payment with what to do next and the receipts uploaded for it. */
export async function getPaymentDetail(
  session: SessionData,
  id: number,
): Promise<Result<PaymentDetailView, ApiError>> {
  const result = await call(session, "GET", `/me/payments/${String(id)}`, detailFullWire, {
    pays: true,
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    ...toRow(wire),
    nextAction: nextActionOf(rawAction(wire.next_action)),
    proofs: (wire.proofs ?? []).map(toProof),
  });
}

/** `POST /me/payments/{id}/cancel`: stops a payment that is still waiting (a transfer nobody made, a page left open). */
export async function cancelMyPayment(
  session: SessionData,
  id: number,
): Promise<Result<PaymentView, ApiError>> {
  const result = await call(session, "POST", `/me/payments/${String(id)}/cancel`, detailWire, {
    body: {},
  });
  return result.ok ? ok(toPayment(result.value.data)) : result;
}

/**
 * `POST /me/payments/{id}/proof`: the receipt of a payment made by hand, one file (multipart). The bytes go from the
 * browser to the web and from the web to the backend; the token never reaches the browser.
 */
export async function uploadProof(
  session: SessionData,
  id: number,
  file: File,
): Promise<Result<ProofView, ApiError>> {
  const form = new FormData();
  form.append("file", file, file.name);
  const result = await call(
    session,
    "POST",
    `/me/payments/${String(id)}/proof`,
    envelope(proofWire),
    { formData: form, pays: true },
  );
  return result.ok ? ok(toProof(result.value.data)) : result;
}
