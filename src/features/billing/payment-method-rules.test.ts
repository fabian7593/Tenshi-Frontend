import { describe, expect, it } from "vitest";
import {
  brandName,
  expiryText,
  orderMethods,
  removeBlock,
  walletBrand,
  type SavedMethodView,
} from "./payment-method-rules";

const method = (patch: Partial<SavedMethodView>): SavedMethodView => ({
  id: 1,
  provider: "stripe",
  type: "card",
  brand: "visa",
  last4: "4242",
  expMonth: 8,
  expYear: 2029,
  wallet: null,
  role: null,
  expired: false,
  expiresSoon: false,
  createdAt: "2026-12-01T00:00:00Z",
  ...patch,
});

describe("saved payment methods", () => {
  it("names a brand or a wallet the way a person knows it", () => {
    expect(brandName(method({ brand: "visa" }))).toBe("Visa");
    expect(brandName(method({ brand: "amex" }))).toBe("American Express");
    expect(brandName(method({ brand: "elo" }))).toBe("Elo");
    expect(brandName(method({ wallet: "apple_pay", brand: "visa" }))).toBe("Apple Pay");
    expect(brandName(method({ brand: "google_pay" }))).toBe("Google Pay");
    expect(walletBrand("paypal")).toBe("PayPal");
    expect(walletBrand("visa")).toBe("visa");
  });

  it("writes the expiry as MM/YY, and nothing when the provider did not say", () => {
    expect(expiryText(method({ expMonth: 8, expYear: 2029 }))).toBe("08/29");
    expect(expiryText(method({ expMonth: null }))).toBeNull();
  });

  it("keeps the principal of a renewing subscription until another one is the principal", () => {
    const principal = method({ id: 1, role: "principal" });
    const other = method({ id: 2 });
    const renewing = { renewsAutomatically: true, renewalProvider: "stripe" };
    expect(removeBlock(principal, { ...renewing, methods: [principal, other] })).toBe(
      "principal_in_use",
    );
    expect(removeBlock(principal, { ...renewing, methods: [principal] })).toBe(
      "last_method_in_use",
    );
    expect(removeBlock(other, { ...renewing, methods: [principal, other] })).toBeNull();
    // No renewal by itself, or one with another provider: any method can go
    expect(
      removeBlock(principal, {
        renewsAutomatically: false,
        renewalProvider: null,
        methods: [principal],
      }),
    ).toBeNull();
    expect(
      removeBlock(principal, {
        renewsAutomatically: true,
        renewalProvider: "tilopay",
        methods: [principal],
      }),
    ).toBeNull();
  });

  it("lists the principal first, then the backup, then the newest", () => {
    const list = orderMethods([
      method({ id: 1, createdAt: "2026-12-01T00:00:00Z" }),
      method({ id: 2, role: "backup" }),
      method({ id: 3, createdAt: "2026-12-05T00:00:00Z" }),
      method({ id: 4, role: "principal" }),
    ]);
    expect(list.map((item) => item.id)).toEqual([4, 2, 3, 1]);
  });
});
