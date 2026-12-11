import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { CouponQuote } from "../coupon-rules";
import { seatsParam } from "./subscription";

/**
 * The calls of the coupons of the person who pays (the organization, in multi mode; they need `organization.billing`):
 * what a coupon would do (`GET /me/coupons/quote`, changes nothing), the coupons already redeemed (`GET /me/coupons`) and
 * redeeming one on its own (`POST /me/coupons/redeem`). A coupon that rides with a purchase goes in `coupon_code` of the
 * payment call (see `dal/payments.ts`).
 */

const quoteWire = envelope(
  z.object({
    code: z.string(),
    currency: z.string(),
    price: z.number().int(),
    discount_amount: z.number().int(),
    total: z.number().int(),
    discount: z.object({
      type: z.enum(["percent", "amount"]),
      percent_off: z.number().int().nullish(),
      amount_off: z.number().int().nullish(),
      duration: z.enum(["once", "repeating", "forever"]),
      charges: z.number().int().nullish(),
    }),
  }),
);

/** `GET /me/coupons/quote`: what the code does to the first charge of a plan price. Nothing is redeemed or counted. */
export async function quoteCoupon(
  session: SessionData,
  input: { code: string; priceId: number; seats: number | null },
): Promise<Result<CouponQuote, ApiError>> {
  const result = await tenshi().request({
    path: "/me/coupons/quote",
    // The coupon takes off the TOTAL of a price per person, once: the seats go along
    query: { code: input.code, price_id: input.priceId, ...seatsParam(input.seats) },
    accessToken: session.at,
    schema: quoteWire,
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return ok({
    code: data.code,
    currency: data.currency,
    price: data.price,
    discountAmount: data.discount_amount,
    total: data.total,
    discount: {
      type: data.discount.type,
      percentOff: data.discount.percent_off ?? null,
      amountOff: data.discount.amount_off ?? null,
      duration: data.discount.duration,
      charges: data.discount.charges ?? null,
    },
  });
}

/** A coupon the owner redeemed. */
export interface RedeemedCoupon {
  id: number;
  code: string;
  name: string | null;
  discountType: "percent" | "amount" | null;
  percentOff: number | null;
  amountOff: number | null;
  currency: string | null;
  duration: "once" | "repeating" | "forever" | null;
  /** Charges the discount still applies to; `null`: every charge. */
  usesLeft: number | null;
  status: "active" | "used";
  /** The codes of the plans it is for; it then takes nothing off a pack of credits. `null`: good for everything. */
  limitedToPlans: readonly string[] | null;
}

const redemptionWire = z.object({
  id: z.number().int(),
  code: z.string().nullish(),
  name: z.string().nullish(),
  discount_type: z.enum(["percent", "amount"]).nullish(),
  percent_off: z.number().int().nullish(),
  amount_off: z.number().int().nullish(),
  currency: z.string().nullish(),
  duration: z.enum(["once", "repeating", "forever"]).nullish(),
  uses_left: z.number().int().nullish(),
  status: z.enum(["active", "used"]),
  limited_to_plans: z.array(z.string()).nullable(),
});

const toRedeemed = (wire: z.infer<typeof redemptionWire>): RedeemedCoupon => ({
  id: wire.id,
  code: wire.code ?? "",
  name: wire.name ?? null,
  discountType: wire.discount_type ?? null,
  percentOff: wire.percent_off ?? null,
  amountOff: wire.amount_off ?? null,
  currency: wire.currency ?? null,
  duration: wire.duration ?? null,
  usesLeft: wire.uses_left ?? null,
  status: wire.status,
  limitedToPlans: wire.limited_to_plans,
});

/** `GET /me/coupons`: the coupons the owner redeemed, newest first. */
export async function listMyCoupons(
  session: SessionData,
): Promise<Result<RedeemedCoupon[], ApiError>> {
  const result = await tenshi().request({
    path: "/me/coupons",
    accessToken: session.at,
    schema: envelope(z.array(redemptionWire)),
  });
  return result.ok ? ok(result.value.data.map(toRedeemed)) : result;
}

/** `POST /me/coupons/redeem`: the next charges are discounted. The same key twice redeems once. */
export async function redeemCoupon(
  session: SessionData,
  code: string,
  idempotencyKey: string,
): Promise<Result<RedeemedCoupon, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/me/coupons/redeem",
    body: { code },
    idempotencyKey,
    accessToken: session.at,
    schema: envelope(redemptionWire),
  });
  return result.ok ? ok(toRedeemed(result.value.data)) : result;
}
