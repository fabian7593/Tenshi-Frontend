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
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import { getConfig } from "@/lib/config/server";
import type { ReceiptView } from "../payment-list-rules";
import type {
  AdminPaymentDetailView,
  AdminPaymentRow,
  AdminProofView,
  EventView,
  RefundView,
} from "../payments-admin-rules";
import { paymentWire } from "./payment-wire";
import { fullWire, toReceiptView, type ReceiptPdf } from "./receipts";

/**
 * The calls of the platform to the payments of everyone (`/payments`, module PAYMENT): the list, one payment with its
 * refunds, receipts and webhooks, the decision on a transfer, the refunds and the receipt of a payment. The backend
 * decides everything and writes an audit line for each change. A call that moves money (a refund) waits longer than
 * the others, because the backend itself waits for the provider, and carries an `Idempotency-Key`.
 */

async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number>;
    idempotencyKey?: string;
    pays?: boolean;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  const { pays, ...rest } = options;
  return tenshi().request({
    method,
    path,
    accessToken: session.at,
    schema,
    // In the language of who reads: the backend names the plans in it
    headers: await languageHeader(),
    ...(pays === true ? { timeoutMs: getConfig().apiPaymentTimeoutMs } : {}),
    ...rest,
  });
}

const text = z.string().nullish();

const rowWire = paymentWire.extend({
  user_id: text,
  plan_name: text,
  organization: z.object({ id: z.string(), name: z.string() }).nullish(),
  payer: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullish(),
  subscription_id: z.number().int().nullish(),
});

const refundWire = z.object({
  id: z.number().int(),
  payment_id: z.number().int(),
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
  reason: text,
  created_by: text,
  failure_reason: text,
  created_date: text,
});

const proofWire = z.object({
  id: z.number().int(),
  file_name: z.string(),
  content_type: z.string(),
  size: z.number().int(),
  status: z.string().nullish(),
  review_note: text,
  reviewed_by: text,
  created_date: text,
});

const eventWire = z.object({
  id: z.number().int(),
  provider: z.string(),
  type: z.string(),
  status: z.string(),
  error: text,
  received_at: text,
});

const detailWire = rowWire.extend({
  refunds: z.array(refundWire).nullish(),
  proofs: z.array(proofWire).nullish(),
  events: z.array(eventWire).nullish(),
});

export const toAdminRow = (wire: z.infer<typeof rowWire>): AdminPaymentRow => ({
  id: wire.id,
  reference: wire.reference,
  status: wire.status,
  amount: wire.amount,
  currency: wire.currency,
  provider: wire.provider,
  purpose: wire.purpose ?? "subscription",
  failureReason: wire.failure_reason ?? null,
  succeededAt: wire.succeeded_at ?? null,
  flow: wire.flow ?? null,
  amountRefunded: wire.amount_refunded ?? 0,
  createdAt: wire.created_date ?? null,
  planCode: wire.plan_code ?? null,
  userId: wire.user_id ?? null,
  planName: wire.plan_name ?? null,
  company: wire.organization ?? null,
  payer: wire.payer == null ? null : { name: wire.payer.name, email: wire.payer.email },
  subscriptionId: wire.subscription_id ?? null,
});

const toRefund = (wire: z.infer<typeof refundWire>): RefundView => ({
  id: wire.id,
  paymentId: wire.payment_id,
  amount: wire.amount,
  currency: wire.currency,
  status: wire.status,
  reason: wire.reason ?? null,
  createdBy: wire.created_by ?? null,
  failureReason: wire.failure_reason ?? null,
  createdAt: wire.created_date ?? null,
});

const toProof = (wire: z.infer<typeof proofWire>): AdminProofView => ({
  id: wire.id,
  fileName: wire.file_name,
  contentType: wire.content_type,
  size: wire.size,
  status: wire.status ?? "submitted",
  reviewNote: wire.review_note ?? null,
  reviewedBy: wire.reviewed_by ?? null,
  createdAt: wire.created_date ?? null,
});

const toEvent = (wire: z.infer<typeof eventWire>): EventView => ({
  id: wire.id,
  provider: wire.provider,
  type: wire.type,
  status: wire.status,
  error: wire.error ?? null,
  receivedAt: wire.received_at ?? null,
});

/** `GET /payments`: one page of every payment, searched (by reference), filtered and sorted by the backend. */
export async function listAdminPayments(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: AdminPaymentRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/payments", listEnvelope(rowWire), { query });
  if (!result.ok) return result;
  const rows = result.value.data.map(toAdminRow);
  return ok({ rows, total: result.value.pagination?.total ?? rows.length });
}

/** `GET /payments/{id}`: one payment with its refunds, the receipts uploaded for it and the webhooks received. */
export async function getAdminPayment(
  session: SessionData,
  id: number,
): Promise<Result<AdminPaymentDetailView, ApiError>> {
  const result = await call(session, "GET", `/payments/${String(id)}`, envelope(detailWire));
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    ...toAdminRow(wire),
    refunds: (wire.refunds ?? []).map(toRefund),
    proofs: (wire.proofs ?? []).map(toProof),
    events: (wire.events ?? []).map(toEvent),
  });
}

const anything = envelope(z.unknown());

/** `POST /payments/{id}/approve`: the money of a transfer arrived; the payment succeeds and what it paid starts. */
export async function approvePayment(
  session: SessionData,
  id: number,
  note: string | null,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `/payments/${String(id)}/approve`, anything, {
    body: note === null ? {} : { note },
    pays: true,
  });
  return result.ok ? ok(true) : result;
}

/** `POST /payments/{id}/reject`: the money did not arrive; the payment fails with the reason the customer reads. */
export async function rejectPayment(
  session: SessionData,
  id: number,
  reason: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `/payments/${String(id)}/reject`, anything, {
    body: { reason },
    pays: true,
  });
  return result.ok ? ok(true) : result;
}

const refundAnswer = envelope(z.object({ payment: rowWire.partial(), refund: refundWire }));

/** What a refund or its resolution answers: the refund as the backend left it, and the payment's state now. */
export interface RefundAnswer {
  refund: RefundView;
  paymentStatus: string | null;
  amountRefunded: number | null;
}

const toAnswer = (data: z.infer<typeof refundAnswer>["data"]): RefundAnswer => ({
  refund: toRefund(data.refund),
  paymentStatus: data.payment.status ?? null,
  amountRefunded: data.payment.amount_refunded ?? null,
});

/**
 * `POST /payments/{id}/refund`: all that is left (`amount` is `null`) or part of it, in minor units. The key is made
 * for the attempt: the same key with the same body answers the first result, never a second refund.
 */
export async function refundPayment(
  session: SessionData,
  id: number,
  input: { amount: number | null; reason: string },
  idempotencyKey: string,
): Promise<Result<RefundAnswer, ApiError>> {
  const body: Record<string, unknown> = {};
  if (input.amount !== null) body.amount = input.amount;
  if (input.reason !== "") body.reason = input.reason;
  const result = await call(session, "POST", `/payments/${String(id)}/refund`, refundAnswer, {
    body,
    idempotencyKey,
    pays: true,
  });
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

/** `POST /payments/{id}/refunds/{refundId}/resolve`: the admin says what the provider did with an open refund. */
export async function resolveRefund(
  session: SessionData,
  id: number,
  refundId: number,
  input: { status: "succeeded" | "failed"; note: string },
): Promise<Result<RefundAnswer, ApiError>> {
  const body: Record<string, unknown> = { status: input.status };
  if (input.note !== "") body.note = input.note;
  const result = await call(
    session,
    "POST",
    `/payments/${String(id)}/refunds/${String(refundId)}/resolve`,
    refundAnswer,
    { body },
  );
  return result.ok ? ok(toAnswer(result.value.data)) : result;
}

/** `GET /payments/{id}/receipt`: the receipt of a payment (a 404 while none was issued). */
export async function getAdminReceipt(
  session: SessionData,
  id: number,
): Promise<Result<ReceiptView, ApiError>> {
  const result = await call(session, "GET", `/payments/${String(id)}/receipt`, envelope(fullWire));
  return result.ok ? ok(toReceiptView(result.value.data)) : result;
}

/** `GET /payments/{id}/receipt/pdf`: the file, to be streamed by the web (the token never reaches the browser). */
export async function getAdminReceiptPdf(
  session: SessionData,
  id: number,
): Promise<Result<ReceiptPdf, ApiError>> {
  const result = await tenshi().request({
    path: `/payments/${String(id)}/receipt/pdf`,
    accessToken: session.at,
    binary: true,
  });
  return result.ok ? ok(result.value as ReceiptPdf) : result;
}

/** A file uploaded by a customer, as the backend sends it. */
export type ProofFile = ReceiptPdf;

/** `GET /payments/{id}/proofs/{proofId}/file`: the receipt a customer uploaded for a transfer. */
export async function getAdminProofFile(
  session: SessionData,
  id: number,
  proofId: number,
): Promise<Result<ProofFile, ApiError>> {
  const result = await tenshi().request({
    path: `/payments/${String(id)}/proofs/${String(proofId)}/file`,
    accessToken: session.at,
    binary: true,
  });
  return result.ok ? ok(result.value as ProofFile) : result;
}
