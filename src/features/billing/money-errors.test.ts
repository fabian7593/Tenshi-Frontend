import { describe, expect, it } from "vitest";
import type { ApiError } from "@/lib/tenshi";
import { moneyRefusal } from "./money-errors";

const http = (status: number, info = "internal developer text"): ApiError =>
  ({ kind: "http", status, info, data: null }) as unknown as ApiError;

describe("moneyRefusal", () => {
  it("names a refund that asks for too much, or cannot be refunded, or reuses a key", () => {
    expect(moneyRefusal("refund", http(400)).reason).toBe("refund_too_much");
    expect(moneyRefusal("refund", http(409)).reason).toBe("payment_not_refundable");
    expect(moneyRefusal("refund", http(422)).reason).toBe("idempotency_key_reused");
  });
  it("names a payment that was decided first, or is not a transfer", () => {
    expect(moneyRefusal("approve", http(409)).reason).toBe("payment_already_decided");
    expect(moneyRefusal("reject", http(409)).reason).toBe("payment_already_decided");
    expect(moneyRefusal("approve", http(400)).reason).toBe("payment_not_manual");
  });
  it("names a refund that is not open any more", () => {
    expect(moneyRefusal("resolve", http(409)).reason).toBe("refund_not_open");
  });
  it("says the provider did not answer on a 502 for any operation, as unavailable", () => {
    for (const operation of ["refund", "approve", "resolve"] as const)
      expect(moneyRefusal(operation, http(502))).toEqual({
        kind: "unavailable",
        reason: "provider_error",
      });
  });
  it("names the refusals of the coupons", () => {
    expect(moneyRefusal("createCoupon", http(409)).reason).toBe("coupon_code_taken");
    expect(moneyRefusal("archiveCoupon", http(409)).reason).toBe("coupon_already_archived");
    expect(moneyRefusal("deleteCoupon", http(409)).reason).toBe("coupon_in_use");
    expect(moneyRefusal("editCoupon", http(409)).reason).toBeUndefined();
  });
  it("never lets the text for developers reach the screen", () => {
    const view = moneyRefusal("refund", http(409, "SECRET-DEVELOPER-TEXT"));
    expect(JSON.stringify(view)).not.toContain("SECRET-DEVELOPER-TEXT");
  });
});
