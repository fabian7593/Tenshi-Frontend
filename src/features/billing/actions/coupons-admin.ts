"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTimeZone } from "next-intl/server";
import type { ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { loadBilling, requireContext } from "@/features/auth/server";
import { COUPON_PERMISSIONS, couponBody, couponIssues } from "../coupon-admin-rules";
import { couponDraftSchema, priceIdsSchema } from "../coupon-admin-schema";
import { archiveCoupon, deleteCoupon, saveCoupon } from "../dal/coupons-admin";
import { decimalSeparator, minorDigits } from "../money";
import { moneyRefusal } from "../money-errors";
import type { CouponAdminState } from "../platform-state";

/**
 * The actions of the platform on the coupons: make one, edit what may change, archive it and delete one nobody used.
 * Each one asks the session for its permission first (hiding a button is comfort; this is the closed door), reads and
 * checks what the browser sent, converts the typed amount to minor units once, and lets the backend judge again. What a
 * coupon takes off is fixed when it is made, and a used coupon is archived, never deleted: a change never rewrites what
 * already happened. A failure comes back as codes, never as the `info` of the backend.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2 ** 31;

function changed(): void {
  revalidatePath("/platform/coupons", "layout");
}

/** Makes a coupon (`id` is `null`; needs `coupon.create`) or edits one (`coupon.update`; its code and discount never change). */
export async function saveCouponAction(
  id: number | null,
  draft: unknown,
  keepPrices: unknown,
): Promise<CouponAdminState> {
  const { session, context } = await requireContext();
  const creating = id === null;
  if (!can(context, creating ? COUPON_PERMISSIONS.create : COUPON_PERMISSIONS.update))
    return { view: FORBIDDEN };
  const parsed = couponDraftSchema.safeParse(draft);
  const prices = priceIdsSchema.safeParse(keepPrices);
  if (!parsed.success || !prices.success || (!creating && !isId(id))) return { view: INVALID };
  // The one currency of the project: an amount coupon is in it, and the backend refuses another one
  const { currency } = await loadBilling();
  const typed = {
    decimal: decimalSeparator(await getLocale()),
    digits: minorDigits(currency),
    currency,
    zone: await getTimeZone(),
  };
  const issues = couponIssues(parsed.data, creating, typed, new Date());
  if (issues.length > 0) return { view: { kind: "refused", issues } };
  const result = await saveCoupon(
    session,
    id,
    couponBody(parsed.data, creating, typed, prices.data),
  );
  if (!result.ok)
    return { view: moneyRefusal(creating ? "createCoupon" : "editCoupon", result.error) };
  changed();
  return { ok: true, coupon: { id: result.value.id, code: result.value.code } };
}

/** Stops a coupon from being redeemed (`coupon.update`); the discounts it already gave stay as they were. */
export async function archiveCouponAction(id: number): Promise<CouponAdminState> {
  const { session, context } = await requireContext();
  if (!can(context, COUPON_PERMISSIONS.update)) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await archiveCoupon(session, id);
  if (!result.ok) return { view: moneyRefusal("archiveCoupon", result.error) };
  changed();
  return { ok: true, coupon: { id: result.value.id, code: result.value.code } };
}

/** Deletes a coupon nobody redeemed (`coupon.delete`); a used one is archived instead and the backend refuses. */
export async function deleteCouponAction(id: number): Promise<CouponAdminState> {
  const { session, context } = await requireContext();
  if (!can(context, COUPON_PERMISSIONS.remove)) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await deleteCoupon(session, id);
  if (!result.ok) return { view: moneyRefusal("deleteCoupon", result.error) };
  changed();
  return { ok: true };
}
