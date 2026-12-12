import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { Party, ReceiptRow, ReceiptView } from "../payment-list-rules";
import { walletBrand } from "../payment-method-rules";

/**
 * The receipts of the person who pays (`/me/receipts`, the organization's in multi mode; they need `organization.billing`):
 * the list, one in full, and the PDF. A receipt is a snapshot: the backend writes every line and it never changes after
 * it was issued, so the web only shows it.
 */

const summaryWire = z.object({
  id: z.number().int(),
  number: z.string(),
  payment_id: z.number().int(),
  currency: z.string(),
  total: z.number().int(),
  issued_at: z.string(),
  refunded_total: z.number().int().nullish(),
});

const party = z.object({
  name: z.string().nullish(),
  tax_id: z.string().nullish(),
  address: z.array(z.string()).nullish(),
  email: z.string().nullish(),
});

export const fullWire = summaryWire.extend({
  language: z.string().nullish(),
  seller: party,
  buyer: party,
  lines: z.array(
    z.object({ description: z.string(), quantity: z.number().int(), amount: z.number().int() }),
  ),
  discount: z.number().int().nullish(),
  credit_applied: z.number().int().nullish(),
  payment: z.object({
    reference: z.string(),
    provider: z.string(),
    method: z
      .object({
        brand: z.string().nullish(),
        last4: z.string().nullish(),
        type: z.string().nullish(),
      })
      .nullish(),
  }),
  refunds: z.array(z.object({ amount: z.number().int(), date: z.string() })).nullish(),
});

const toRow = (wire: z.infer<typeof summaryWire>): ReceiptRow => ({
  id: wire.id,
  number: wire.number,
  paymentId: wire.payment_id,
  currency: wire.currency,
  total: wire.total,
  issuedAt: wire.issued_at,
  refundedTotal: wire.refunded_total ?? 0,
});

const toParty = (wire: z.infer<typeof party>): Party => ({
  name: wire.name ?? null,
  taxId: wire.tax_id ?? null,
  address: wire.address ?? [],
  email: wire.email ?? null,
});

/** `GET /me/receipts`: one page, newest first. */
export async function listReceipts(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: ReceiptRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/me/receipts",
    query,
    accessToken: session.at,
    schema: listEnvelope(summaryWire),
  });
  if (!result.ok) return result;
  return ok({
    rows: result.value.data.map(toRow),
    total: result.value.pagination?.total ?? result.value.data.length,
  });
}

/** `GET /me/receipts/get`: one receipt in full. A receipt of someone else is a 404. */
export async function getReceipt(
  session: SessionData,
  id: number,
): Promise<Result<ReceiptView, ApiError>> {
  const result = await tenshi().request({
    path: "/me/receipts/get",
    query: { id },
    accessToken: session.at,
    schema: envelope(fullWire),
  });
  return result.ok ? ok(toReceiptView(result.value.data)) : result;
}

/** One receipt in full as the screens read it (the customer's `/me/receipts/get` and the platform's `/payments/{id}/receipt`). */
export function toReceiptView(wire: z.infer<typeof fullWire>): ReceiptView {
  const method = wire.payment.method ?? null;
  return {
    ...toRow(wire),
    language: wire.language ?? "en",
    seller: toParty(wire.seller),
    buyer: toParty(wire.buyer),
    lines: wire.lines,
    discount: wire.discount ?? 0,
    creditApplied: wire.credit_applied ?? 0,
    paymentReference: wire.payment.reference,
    provider: wire.payment.provider,
    method:
      method === null
        ? null
        : {
            brand: method.brand == null ? null : walletBrand(method.brand),
            last4: method.last4 ?? null,
            wallet: method.type === "wallet",
          },
    refunds: wire.refunds ?? [],
  };
}

/** The PDF of a receipt as the backend made it (in the language it was issued in). */
export interface ReceiptPdf {
  bytes: Uint8Array;
  contentType: string;
  disposition: string | null;
}

/** `GET /me/receipts/pdf`: the file, to be streamed by the web (the token never reaches the browser). */
export async function getReceiptPdf(
  session: SessionData,
  id: number,
): Promise<Result<ReceiptPdf, ApiError>> {
  const result = await tenshi().request({
    path: "/me/receipts/pdf",
    query: { id },
    accessToken: session.at,
    binary: true,
  });
  return result.ok ? ok(result.value as ReceiptPdf) : result;
}
