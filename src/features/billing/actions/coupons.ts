"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { frontendConfig } from "../../../../tenshi-web.config";
import { canManageBilling } from "../access";
import { cleanCouponCode, couponProblemOf } from "../coupon-rules";
import { quoteCoupon, redeemCoupon } from "../dal/coupons";
import { isSeats } from "../seat-rules";
import type { CouponState, RedeemState } from "../state";

/**
 * The actions of coupons. The quote changes nothing (the backend does not count it as a use); redeeming a coupon on its
 * own is for a coupon that is meant for the next charges. Each one asks the session for the right to manage the billing
 * first, and the backend judges again (the code, the plan it is for, the places left).
 */

const KEY = /^[A-Za-z0-9._-]{8,64}$/;
const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/** `GET /me/coupons/quote`: whether the code is good for this price. What it takes off is in the quote of the purchase. */
export async function quoteCouponAction(
  priceId: number,
  code: string,
  seats: number | null = null,
): Promise<CouponState> {
  const { session, context } = await requireContext();
  if (!frontendConfig.PAYMENTS.COUPONS) return { problem: "unavailable" };
  if (!canManageBilling(context)) return { problem: "forbidden" };
  const clean = cleanCouponCode(code);
  if (clean === null || !isId(priceId) || !isSeats(seats)) return { problem: "invalid" };
  const result = await quoteCoupon(session, { code: clean, priceId, seats });
  if (!result.ok) return { problem: couponProblemOf(errorViewOf(result.error)) };
  return { code: result.value.code };
}

/** `POST /me/coupons/redeem`: the coupon is kept for the next charges. The same key twice redeems once. */
export async function redeemCouponAction(code: string, key: string): Promise<RedeemState> {
  const { session, context } = await requireContext();
  if (!frontendConfig.PAYMENTS.COUPONS) return { problem: "unavailable" };
  if (!canManageBilling(context)) return { problem: "forbidden" };
  const clean = cleanCouponCode(code);
  if (clean === null || !KEY.test(key)) return { problem: "invalid" };
  const result = await redeemCoupon(session, clean, key);
  if (!result.ok) return { problem: couponProblemOf(errorViewOf(result.error)) };
  revalidatePath("/billing", "layout");
  return { ok: true };
}
