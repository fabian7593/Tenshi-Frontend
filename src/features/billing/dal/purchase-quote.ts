import "server-only";
import { z } from "zod";
import { envelope, ok, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { PurchaseQuote } from "../purchase-quote";
import { call } from "./payment-wire";
import { seatsParam } from "./subscription";

const amount = z.number().int();

const quoteWire = envelope(
  z.object({
    plan_code: z.string(),
    price_id: z.number().int(),
    currency: z.string(),
    unit_amount: amount,
    quantity: z.number().int().nullable(),
    subtotal: amount,
    discount: amount,
    coupon_code: z.string().nullable(),
    credit: amount,
    total: amount,
    renews_current: z.boolean(),
    period_start: z.string(),
    period_end: z.string().nullable(),
    trial: z
      .object({ days: z.number().int(), first_charge_at: z.string(), first_charge: amount })
      .nullable(),
  }),
);

/**
 * `GET /me/subscription/quote`: what `POST /me/subscription` would charge now, with no side effect (no coupon is
 * redeemed, no credit is used, no trial starts). It needs the same right and answers the same refusals as the purchase.
 */
export async function getPurchaseQuote(
  session: SessionData,
  input: { planCode: string; priceId: number; seats: number | null; couponCode: string | null },
): Promise<Result<PurchaseQuote, ApiError>> {
  const result = await call(session, "GET", "/me/subscription/quote", quoteWire, {
    query: {
      plan_code: input.planCode,
      price_id: input.priceId,
      ...seatsParam(input.seats),
      ...(input.couponCode === null ? {} : { coupon_code: input.couponCode }),
    },
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return ok({
    planCode: data.plan_code,
    priceId: data.price_id,
    currency: data.currency,
    unitAmount: data.unit_amount,
    seats: data.quantity,
    subtotal: data.subtotal,
    discount: data.discount,
    couponCode: data.coupon_code,
    credit: data.credit,
    total: data.total,
    renewsCurrent: data.renews_current,
    periodStart: data.period_start,
    periodEnd: data.period_end,
    trial:
      data.trial === null
        ? null
        : {
            days: data.trial.days,
            firstChargeAt: data.trial.first_charge_at,
            firstCharge: data.trial.first_charge,
          },
  });
}
