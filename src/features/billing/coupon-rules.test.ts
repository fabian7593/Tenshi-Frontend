import { describe, expect, it } from "vitest";
import { cleanCouponCode, couponProblemOf, takesCoupon } from "./coupon-rules";

describe("the problems of a coupon", () => {
  it("reads each code of the backend as its own problem", () => {
    for (const reason of ["not_found", "not_redeemable", "limit_reached", "not_applicable"])
      expect(couponProblemOf({ kind: "refused", reason })).toBe(reason);
  });

  it("reads the kind of failure when there is no code", () => {
    expect(couponProblemOf({ kind: "tooMany" })).toBe("tooMany");
    expect(couponProblemOf({ kind: "forbidden" })).toBe("forbidden");
    expect(couponProblemOf({ kind: "unavailable" })).toBe("unavailable");
    expect(couponProblemOf({ kind: "refused" })).toBe("invalid");
    expect(couponProblemOf({ kind: "refused", reason: "something_else" })).toBe("invalid");
  });

  it("reads a 404 with no reason as the coupons being off, not as a wrong code", () => {
    expect(couponProblemOf({ kind: "notFound" })).toBe("unavailable");
    expect(couponProblemOf({ kind: "notFound", reason: "not_found" })).toBe("not_found");
  });
});

describe("the code of a coupon", () => {
  it("is trimmed and upper-cased; anything that is not a code is refused", () => {
    expect(cleanCouponCode("  summer-20 ")).toBe("SUMMER-20");
    expect(cleanCouponCode("")).toBeNull();
    expect(cleanCouponCode("   ")).toBeNull();
    expect(cleanCouponCode("bad code!")).toBeNull();
    expect(cleanCouponCode("x".repeat(200))).toBeNull();
  });

  it("goes only with a purchase or the next period", () => {
    expect(takesCoupon("buy")).toBe(true);
    expect(takesCoupon("renew")).toBe(true);
    for (const kind of ["trial", "change", "other"]) expect(takesCoupon(kind)).toBe(false);
  });
});
