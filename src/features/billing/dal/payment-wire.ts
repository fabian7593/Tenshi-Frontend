import "server-only";
import { z } from "zod";
import { tenshi, type ApiError, type HttpMethod, type Output, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import { getConfig } from "@/lib/config/server";
import type { PaymentView, RawNextAction } from "../payment-rules";

/** A payment as the backend writes it, and the call every read and every order of payments goes through. */

export async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    /** A file, sent as multipart. */
    formData?: FormData;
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
    // The page of the provider and the receipt name the plan in the language the person reads
    headers: await languageHeader(),
    ...(pays === true ? { timeoutMs: getConfig().apiPaymentTimeoutMs } : {}),
    ...rest,
  });
}

/** What the backend says to do next: every type brings its own fields, all of them optional here. */
export const nextActionWire = z
  .object({
    type: z.string(),
    url: z.string().nullish(),
    provider: z.string().nullish(),
    client_secret: z.string().nullish(),
    publishable_key: z.string().nullish(),
    iframe_url: z.string().nullish(),
    sdk_token: z.string().nullish(),
    method: z.string().nullish(),
    reference: z.string().nullish(),
    amount: z.number().nullish(),
    currency: z.string().nullish(),
    amount_display: z.string().nullish(),
    instructions: z.record(z.string(), z.unknown()).nullish(),
  })
  .loose();
export const rawAction = (
  wire: z.infer<typeof nextActionWire> | undefined,
): RawNextAction | undefined => wire;

export const paymentWire = z.object({
  id: z.number().int(),
  reference: z.string(),
  organization_id: z.string().nullish(),
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
  provider: z.string(),
  purpose: z.string().optional(),
  /** Backend 2.1r: the seats the plan has with this payment (a price per person). */
  quantity: z.number().int().nullish(),
  failure_reason: z.string().nullish(),
  succeeded_at: z.string().nullish(),
  flow: z.string().nullish(),
  amount_refunded: z.number().int().nullish(),
  created_date: z.string().nullish(),
  plan_code: z.string().nullish(),
  next_action: nextActionWire.optional(),
});
export type PaymentWire = z.infer<typeof paymentWire>;

export function toPayment(wire: PaymentWire): PaymentView {
  return {
    id: wire.id,
    reference: wire.reference,
    status: wire.status,
    amount: wire.amount,
    currency: wire.currency,
    provider: wire.provider,
    purpose: wire.purpose ?? "subscription",
    organizationId: wire.organization_id ?? null,
    seats: wire.quantity ?? null,
    failureReason: wire.failure_reason ?? null,
    succeededAt: wire.succeeded_at ?? null,
  };
}
