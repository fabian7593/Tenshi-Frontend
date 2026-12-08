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
import type { CouponView, DiscountType, Duration } from "../coupon-admin-rules";

/**
 * The calls of the platform to the coupons (`/coupon/*`, module COUPON): the list, one coupon, make, edit, archive and
 * delete. The backend keeps every change in its audit; a coupon that was redeemed cannot be deleted (`in_use`).
 */

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

/** The targets come as a list; the contract also allows a text, so a text is read as a list too. */
const listWire = z.union([z.array(z.unknown()), z.string()]).nullish();

function listOf(wire: z.infer<typeof listWire>): unknown[] {
  if (wire === null || wire === undefined) return [];
  if (Array.isArray(wire)) return wire;
  try {
    const parsed: unknown = JSON.parse(wire);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return wire.split(",").filter((item) => item.trim() !== "");
  }
}

const couponWire = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  discount_type: z.string(),
  percent_off: z.number().nullish(),
  amount_off: z.number().nullish(),
  currency: z.string().nullish(),
  duration: z.string(),
  duration_periods: z.number().nullish(),
  max_redemptions: z.number().nullish(),
  redeemed_count: z.number().int().nullish(),
  max_per_owner: z.number().int().nullish(),
  expires_at: z.string().nullish(),
  applies_to_plans: listWire,
  applies_to_prices: listWire,
  status: z.string(),
  created_date: z.string().nullish(),
});

const DURATION: readonly string[] = ["once", "repeating", "forever"];

export function toCoupon(wire: z.infer<typeof couponWire>): CouponView {
  return {
    id: wire.id,
    code: wire.code,
    name: wire.name,
    discountType: (wire.discount_type === "amount" ? "amount" : "percent") satisfies DiscountType,
    percentOff: wire.percent_off ?? null,
    amountOff: wire.amount_off ?? null,
    currency: wire.currency ?? null,
    duration: (DURATION.includes(wire.duration) ? wire.duration : "once") as Duration,
    durationPeriods: wire.duration_periods ?? null,
    maxRedemptions: wire.max_redemptions ?? null,
    redeemedCount: wire.redeemed_count ?? 0,
    maxPerOwner: wire.max_per_owner ?? 1,
    expiresAt: wire.expires_at ?? null,
    plans: listOf(wire.applies_to_plans).map(String),
    prices: listOf(wire.applies_to_prices)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
    status: wire.status,
    createdAt: wire.created_date ?? null,
  };
}

/** `GET /coupon/get_all`: one page, searched, filtered and sorted by the backend. */
export async function listCoupons(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: CouponView[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/coupon/get_all", listEnvelope(couponWire), {
    query,
  });
  if (!result.ok) return result;
  const rows = result.value.data.map(toCoupon);
  return ok({ rows, total: result.value.pagination?.total ?? rows.length });
}

/** `GET /coupon/get?id=`: one coupon. */
export async function getCoupon(
  session: SessionData,
  id: number,
): Promise<Result<CouponView, ApiError>> {
  const result = await call(session, "GET", "/coupon/get", envelope(couponWire), {
    query: { id },
  });
  return result.ok ? ok(toCoupon(result.value.data)) : result;
}

/** `POST /coupon/add` (no id) or `PUT /coupon/edit?id=` (the name, the limits, the day and the targets only). */
export async function saveCoupon(
  session: SessionData,
  id: number | null,
  body: Record<string, unknown>,
): Promise<Result<CouponView, ApiError>> {
  const result =
    id === null
      ? await call(session, "POST", "/coupon/add", envelope(couponWire), { body })
      : await call(session, "PUT", "/coupon/edit", envelope(couponWire), { query: { id }, body });
  return result.ok ? ok(toCoupon(result.value.data)) : result;
}

/** `POST /coupon/archive?id=`: it cannot be redeemed any more; the discounts it already gave stay as they were. */
export async function archiveCoupon(
  session: SessionData,
  id: number,
): Promise<Result<CouponView, ApiError>> {
  const result = await call(session, "POST", "/coupon/archive", envelope(couponWire), {
    query: { id },
    body: {},
  });
  return result.ok ? ok(toCoupon(result.value.data)) : result;
}

/** `DELETE /coupon/delete?id=`: only a coupon nobody redeemed. */
export async function deleteCoupon(
  session: SessionData,
  id: number,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/coupon/delete", envelope(z.unknown()), {
    query: { id },
  });
  return result.ok ? ok(true) : result;
}
