import { describe, expect, it } from "vitest";
import {
  EMPTY_COUPON_DRAFT,
  couponActions,
  couponBody,
  couponIssues,
  draftOfCoupon,
  stateOf,
  type CouponDraft,
  type CouponView,
} from "./coupon-admin-rules";

const NOW = new Date("2026-06-15T12:00:00Z");
const typed = { decimal: "." as const, digits: 2, zone: "UTC" };

const percent: CouponDraft = {
  ...EMPTY_COUPON_DRAFT,
  code: "summer-20",
  name: "Summer 20",
  percentOff: "20",
};

const coupon: CouponView = {
  id: 7,
  code: "SUMMER20",
  name: "Summer 20",
  discountType: "percent",
  percentOff: 20,
  amountOff: null,
  currency: null,
  duration: "once",
  durationPeriods: null,
  maxRedemptions: 10,
  redeemedCount: 0,
  maxPerOwner: 1,
  expiresAt: "2026-12-31T23:59:59.000Z",
  plans: ["pro"],
  prices: [3, 4],
  status: "active",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("stateOf", () => {
  it("is archived before anything else", () => {
    expect(stateOf({ ...coupon, status: "archived", redeemedCount: 10 }, NOW)).toBe("archived");
  });
  it("is expired from the instant of its last day, and active before", () => {
    expect(stateOf({ ...coupon, expiresAt: "2026-06-15T11:59:59.000Z" }, NOW)).toBe("expired");
    expect(stateOf(coupon, NOW)).toBe("active");
  });
  it("is used up when every use was made, and active without a limit", () => {
    expect(stateOf({ ...coupon, redeemedCount: 10 }, NOW)).toBe("usedUp");
    expect(
      stateOf({ ...coupon, maxRedemptions: null, redeemedCount: 999, expiresAt: null }, NOW),
    ).toBe("active");
  });
});

describe("couponActions", () => {
  const all = () => true;
  it("edits and archives a live coupon, and deletes one nobody used", () => {
    expect(couponActions(coupon, all)).toEqual({ edit: true, archive: true, remove: true });
  });
  it("never deletes a coupon that was used: it is archived", () => {
    expect(couponActions({ ...coupon, redeemedCount: 1 }, all)).toEqual({
      edit: true,
      archive: true,
      remove: false,
    });
  });
  it("offers nothing to change on an archived coupon", () => {
    const actions = couponActions({ ...coupon, status: "archived" }, all);
    expect(actions.edit).toBe(false);
    expect(actions.archive).toBe(false);
  });
  it("follows the permissions one by one", () => {
    const only = (key: string) => (permission: string) => permission === key;
    expect(couponActions(coupon, only("coupon.update"))).toEqual({
      edit: true,
      archive: true,
      remove: false,
    });
    expect(couponActions(coupon, only("coupon.delete"))).toEqual({
      edit: false,
      archive: false,
      remove: true,
    });
    expect(couponActions(coupon, () => false)).toEqual({
      edit: false,
      archive: false,
      remove: false,
    });
  });
});

describe("couponIssues", () => {
  it("accepts a complete percent coupon", () => {
    expect(couponIssues(percent, true, typed, NOW)).toEqual([]);
  });
  it("asks for the name, the code and the percent", () => {
    const fields = couponIssues(EMPTY_COUPON_DRAFT, true, typed, NOW).map((item) => item.field);
    expect(fields).toEqual(["name", "code", "percent_off"]);
  });
  it("checks the code, the percent range and the repeat count", () => {
    const found = couponIssues(
      { ...percent, code: "a b", percentOff: "101", duration: "repeating", periods: "0" },
      true,
      typed,
      NOW,
    );
    expect(found).toEqual([
      { field: "code", code: "format" },
      { field: "percent_off", code: "out_of_range" },
      { field: "duration_periods", code: "out_of_range" },
    ]);
  });
  it("checks the amount and the currency of a fixed coupon", () => {
    const fixed: CouponDraft = {
      ...percent,
      discountType: "amount",
      amountOff: "0",
      currency: "US",
    };
    expect(couponIssues(fixed, true, typed, NOW).map((item) => item.field)).toEqual([
      "amount_off",
      "currency",
    ]);
    expect(couponIssues({ ...fixed, amountOff: "5", currency: "usd" }, true, typed, NOW)).toEqual(
      [],
    );
  });
  it("checks the limits and a last day in the past only for a new coupon", () => {
    const limited = { ...percent, maxRedemptions: "0", maxPerOwner: "", expiresDay: "2026-06-01" };
    expect(couponIssues(limited, true, typed, NOW).map((item) => item.field)).toEqual([
      "max_redemptions",
      "max_per_owner",
      "expires_at",
    ]);
    expect(
      couponIssues({ ...limited, maxRedemptions: "", maxPerOwner: "1" }, false, typed, NOW),
    ).toEqual([]);
  });
  it("does not ask again for what cannot change once the coupon exists", () => {
    expect(couponIssues({ ...EMPTY_COUPON_DRAFT, name: "Renamed" }, false, typed, NOW)).toEqual([]);
  });
});

describe("couponBody", () => {
  it("sends the code in capitals and only the fields of a percent coupon", () => {
    expect(
      couponBody(
        { ...percent, maxRedemptions: "50", expiresDay: "2026-12-31", plans: ["pro"] },
        true,
        typed,
      ),
    ).toEqual({
      name: "Summer 20",
      max_redemptions: 50,
      max_per_owner: 1,
      expires_at: "2026-12-31T23:59:59.000Z",
      applies_to_plans: ["pro"],
      applies_to_prices: [],
      code: "SUMMER-20",
      discount_type: "percent",
      duration: "once",
      percent_off: 20,
    });
  });
  it("sends a fixed amount in minor units with its currency, and the repeat count", () => {
    const body = couponBody(
      {
        ...percent,
        discountType: "amount",
        amountOff: "5.5",
        currency: "usd",
        duration: "repeating",
        periods: "3",
      },
      true,
      typed,
    );
    expect(body).toMatchObject({
      discount_type: "amount",
      amount_off: 550,
      currency: "USD",
      duration: "repeating",
      duration_periods: 3,
    });
    expect(body).not.toHaveProperty("percent_off");
  });
  it("never sends what is fixed when an existing coupon is edited, and keeps its prices", () => {
    const draft = draftOfCoupon(coupon, typed);
    const body = couponBody({ ...draft, name: "Renamed" }, false, typed, coupon.prices);
    expect(body).toEqual({
      name: "Renamed",
      max_redemptions: 10,
      max_per_owner: 1,
      expires_at: "2026-12-31T23:59:59.000Z",
      applies_to_plans: ["pro"],
      applies_to_prices: [3, 4],
    });
  });
  it("sends no limit as null", () => {
    expect(couponBody(percent, true, typed)).toMatchObject({
      max_redemptions: null,
      expires_at: null,
    });
  });
});

describe("draftOfCoupon", () => {
  it("writes the amount in the currency of the coupon and the last day as a day", () => {
    const fixed: CouponView = {
      ...coupon,
      discountType: "amount",
      percentOff: null,
      amountOff: 550,
      currency: "USD",
    };
    const draft = draftOfCoupon(fixed, typed);
    expect(draft.amountOff).toBe("5.50");
    expect(draft.expiresDay).toBe("2026-12-31");
    expect(draft.percentOff).toBe("");
  });

  it("the last day is the one of the billing dates, and an edit does not move it", () => {
    const lima = { ...typed, zone: "America/Lima" };
    const kept = { ...coupon, expiresAt: "2027-01-01T04:59:59.000Z" };
    const draft = draftOfCoupon(kept, lima);
    expect(draft.expiresDay).toBe("2026-12-31");
    expect(couponBody(draft, false, lima)).toMatchObject({ expires_at: kept.expiresAt });
  });
});
