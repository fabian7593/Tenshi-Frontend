import { dayIn, endOfDayIn } from "@/lib/i18n/day";
import type { ApiIssue } from "@/lib/api-error";
import type { TableSpec } from "@/lib/table";
import { fromMinorUnits, toMinorUnits } from "./money";

/**
 * The rules of the coupons of the platform (`/platform/coupons`). Pure: the list, the editor and the actions check the
 * same functions, and the backend judges again every time. A coupon is never rewritten once it was used: what it takes
 * off (type, percent, amount, duration) is fixed when it is made, and a coupon that was redeemed is archived, never
 * deleted, so the discount of the charges that already happened stays true.
 */

/** What the backend can sort and filter the coupons by (`GET /coupon/get_all`). */
export const COUPONS_TABLE: TableSpec = {
  sorts: ["code", "name", "status", "redeemed_count", "expires_at", "created_date"],
  filters: ["status", "discount_type"],
  // Newest first: the coupon just made is at the top, whatever its code
  defaultSort: { sort: "created_date", order: "desc" },
  defaultSize: 25,
};

export const COUPON_PERMISSIONS = {
  read: "coupon.get_all",
  readOne: "coupon.get_by_id",
  create: "coupon.create",
  update: "coupon.update",
  remove: "coupon.delete",
} as const;

export const COUPON_STATUSES = ["active", "archived"] as const;
export const DISCOUNT_TYPES = ["percent", "amount"] as const;
export const DURATIONS = ["once", "repeating", "forever"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
export type Duration = (typeof DURATIONS)[number];

export const COUPON_NAME_MAX = 150;
/** `^[A-Za-z0-9][A-Za-z0-9_-]{1,49}$` of the backend: 2 to 50 letters, digits, `_` or `-`; it is kept in capitals. */
export const COUPON_CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,49}$/;
export const MAX_REDEMPTIONS_LIMIT = 100_000_000;
export const MAX_PER_OWNER_LIMIT = 1000;
export const MAX_PERIODS = 1200;

/** A coupon as the platform reads it. */
export interface CouponView {
  id: number;
  code: string;
  name: string;
  discountType: DiscountType;
  percentOff: number | null;
  amountOff: number | null;
  currency: string | null;
  duration: Duration;
  durationPeriods: number | null;
  maxRedemptions: number | null;
  redeemedCount: number;
  maxPerOwner: number;
  expiresAt: string | null;
  plans: readonly string[];
  prices: readonly number[];
  status: string;
  createdAt: string | null;
}

/** What the badge and the menu need to know: archived by hand, ended by its date, used up, or available. */
export type CouponState = "active" | "archived" | "expired" | "usedUp";

export function stateOf(
  coupon: Pick<CouponView, "status" | "expiresAt" | "maxRedemptions" | "redeemedCount">,
  now: Date,
): CouponState {
  if (coupon.status === "archived") return "archived";
  if (coupon.expiresAt !== null && new Date(coupon.expiresAt) <= now) return "expired";
  if (coupon.maxRedemptions !== null && coupon.redeemedCount >= coupon.maxRedemptions)
    return "usedUp";
  return "active";
}

/** What the platform may do with one coupon, from its state, its use and the permissions. */
export interface CouponActions {
  edit: boolean;
  archive: boolean;
  /** Only a coupon nobody redeemed can be deleted: the rest is archived. */
  remove: boolean;
}

export function couponActions(
  coupon: Pick<CouponView, "status" | "redeemedCount">,
  has: (permission: string) => boolean,
): CouponActions {
  const live = coupon.status !== "archived";
  return {
    edit: has(COUPON_PERMISSIONS.update) && live,
    archive: has(COUPON_PERMISSIONS.update) && live,
    remove: has(COUPON_PERMISSIONS.remove) && coupon.redeemedCount === 0,
  };
}

/** What the editor holds while the person types; every number is text until it is checked. */
export interface CouponDraft {
  code: string;
  name: string;
  discountType: DiscountType;
  percentOff: string;
  amountOff: string;
  currency: string;
  duration: Duration;
  periods: string;
  maxRedemptions: string;
  maxPerOwner: string;
  /** The last day it can be redeemed (`YYYY-MM-DD`); empty: no end. */
  expiresDay: string;
  plans: string[];
}

export const EMPTY_COUPON_DRAFT: CouponDraft = {
  code: "",
  name: "",
  discountType: "percent",
  percentOff: "",
  amountOff: "",
  currency: "USD",
  duration: "once",
  periods: "",
  maxRedemptions: "",
  maxPerOwner: "1",
  expiresDay: "",
  plans: [],
};

/** How the form writes and reads: the decimal sign, the decimals of the currency, and the zone its days belong to. */
export interface TypedFormat {
  decimal: "." | ",";
  digits: number;
  zone: string;
}

/** The draft of a coupon that exists. */
export function draftOfCoupon(
  coupon: CouponView,
  { decimal, digits, zone }: TypedFormat,
): CouponDraft {
  return {
    code: coupon.code,
    name: coupon.name,
    discountType: coupon.discountType,
    percentOff: coupon.percentOff === null ? "" : String(coupon.percentOff),
    amountOff: coupon.amountOff === null ? "" : fromMinorUnits(coupon.amountOff, digits, decimal),
    currency: coupon.currency ?? "USD",
    duration: coupon.duration,
    periods: coupon.durationPeriods === null ? "" : String(coupon.durationPeriods),
    maxRedemptions: coupon.maxRedemptions === null ? "" : String(coupon.maxRedemptions),
    maxPerOwner: String(coupon.maxPerOwner),
    expiresDay: coupon.expiresAt === null ? "" : dayIn(coupon.expiresAt, zone),
    plans: [...coupon.plans],
  };
}

const issue = (field: string, code: string, params?: ApiIssue["params"]): ApiIssue => ({
  field,
  code,
  ...(params === undefined ? {} : { params }),
});

function whole(text: string, min: number, max: number): number | null {
  if (!/^\d{1,10}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

/**
 * The problems of a draft, in the codes the screens already have a text for. `creating` also checks the fields that
 * can only be set once (code, discount, duration). Empty: it can be sent.
 */
export function couponIssues(
  draft: CouponDraft,
  creating: boolean,
  typed: TypedFormat,
  now: Date,
): ApiIssue[] {
  const issues: ApiIssue[] = [];
  const name = draft.name.trim();
  if (name === "") issues.push(issue("name", "required"));
  else if (name.length > COUPON_NAME_MAX)
    issues.push(issue("name", "too_long", { max: COUPON_NAME_MAX }));
  if (creating) {
    const code = draft.code.trim();
    if (code === "") issues.push(issue("code", "required"));
    else if (!COUPON_CODE.test(code)) issues.push(issue("code", "format"));
    if (draft.discountType === "percent") {
      if (whole(draft.percentOff, 1, 100) === null)
        issues.push(
          issue("percent_off", draft.percentOff.trim() === "" ? "required" : "out_of_range"),
        );
    } else {
      const amount = toMinorUnits(draft.amountOff, typed.decimal, typed.digits);
      if (draft.amountOff.trim() === "") issues.push(issue("amount_off", "required"));
      else if (amount === null || amount <= 0) issues.push(issue("amount_off", "invalid"));
      if (!/^[A-Za-z]{3}$/.test(draft.currency.trim())) issues.push(issue("currency", "format"));
    }
    if (draft.duration === "repeating" && whole(draft.periods, 1, MAX_PERIODS) === null)
      issues.push(
        issue("duration_periods", draft.periods.trim() === "" ? "required" : "out_of_range"),
      );
  }
  if (
    draft.maxRedemptions.trim() !== "" &&
    whole(draft.maxRedemptions, 1, MAX_REDEMPTIONS_LIMIT) === null
  )
    issues.push(issue("max_redemptions", "out_of_range"));
  if (whole(draft.maxPerOwner, 1, MAX_PER_OWNER_LIMIT) === null)
    issues.push(
      issue("max_per_owner", draft.maxPerOwner.trim() === "" ? "required" : "out_of_range"),
    );
  if (draft.expiresDay !== "") {
    if (endOfDayIn(draft.expiresDay, typed.zone) === null)
      issues.push(issue("expires_at", "invalid"));
    else if (creating && draft.expiresDay < dayIn(now, typed.zone))
      issues.push(issue("expires_at", "out_of_range"));
  }
  return issues;
}

/**
 * The body of `POST /coupon/add` (a new coupon) or `PUT /coupon/edit` (only the name, the limits, the date and the
 * targets: what it takes off never changes). `keepPrices` carries the price ids a coupon already points to, which the
 * editor does not show, so an edit does not clear them. Call it only when `couponIssues` is empty.
 */
export function couponBody(
  draft: CouponDraft,
  creating: boolean,
  typed: TypedFormat,
  keepPrices: readonly number[] = [],
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: draft.name.trim(),
    max_redemptions: draft.maxRedemptions.trim() === "" ? null : Number(draft.maxRedemptions),
    max_per_owner: Number(draft.maxPerOwner),
    expires_at: draft.expiresDay === "" ? null : endOfDayIn(draft.expiresDay, typed.zone),
    applies_to_plans: draft.plans,
    applies_to_prices: [...keepPrices],
  };
  if (!creating) return body;
  body.code = draft.code.trim().toUpperCase();
  body.discount_type = draft.discountType;
  body.duration = draft.duration;
  if (draft.duration === "repeating") body.duration_periods = Number(draft.periods);
  if (draft.discountType === "percent") body.percent_off = Number(draft.percentOff);
  else {
    body.amount_off = toMinorUnits(draft.amountOff, typed.decimal, typed.digits);
    body.currency = draft.currency.trim().toUpperCase();
  }
  return body;
}
