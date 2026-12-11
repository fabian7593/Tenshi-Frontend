import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { PackQuote } from "../checkout-rules";
import { call } from "./payment-wire";
import { methodBody, pay, type Method, type PaymentAnswer } from "./payments";

/**
 * `POST /me/credits/packs/{id}/purchase`: buys a pack of credits through the same payment methods. The answer is the
 * payment and what to do next, as a plan purchase; the credits arrive only when the payment is `succeeded` (the backend
 * adds them then), never before.
 */
export async function buyPack(
  session: SessionData,
  input: { packId: number; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const path = `/me/credits/packs/${String(input.packId)}/purchase`;
  return pay(session, path, methodBody(input.method), idempotencyKey);
}

const packWire = z.object({ id: z.number().int(), name: z.string(), is_active: z.boolean() });

const quoteWire = envelope(
  z.object({
    credits: z.number().int(),
    currency: z.string(),
    price: z.number().int(),
    discount: z.number().int(),
    coupon_code: z.string().nullable(),
    total: z.number().int(),
  }),
);

/**
 * The pack a checkout of credits points at: its name, from the packs on sale, and what the purchase would charge now
 * (`GET /me/credits/packs/{id}/quote`: the price less the coupon already redeemed). The quote needs the same right as the
 * purchase. `null`: no such pack on sale (the screen goes back to the credits page).
 */
export async function findPackOnSale(
  session: SessionData,
  id: number,
): Promise<Result<PackQuote | null, ApiError>> {
  const [packs, quote] = await Promise.all([
    tenshi().request({
      path: "/me/credits/packs",
      accessToken: session.at,
      headers: await languageHeader(),
      schema: listEnvelope(packWire),
    }),
    call(session, "GET", `/me/credits/packs/${String(id)}/quote`, quoteWire),
  ]);
  if (!packs.ok) return packs;
  const pack = packs.value.data.find((item) => item.id === id && item.is_active);
  if (pack === undefined) return ok(null);
  if (!quote.ok)
    return quote.error.kind === "http" && quote.error.status === 404 ? ok(null) : quote;
  const { credits, currency, price, discount, coupon_code: couponCode, total } = quote.value.data;
  return ok({ name: pack.name, credits, currency, price, discount, couponCode, total });
}
