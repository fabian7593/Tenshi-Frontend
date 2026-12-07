import { describe, expect, it } from "vitest";
import { formStays, resultKindOf } from "./checkout-result-rules";
import type { PaymentView } from "./payment-rules";

const payment: PaymentView = {
  id: 1,
  reference: "PAY-ABCD1234",
  status: "succeeded",
  amount: 1900,
  currency: "USD",
  provider: "stripe",
  purpose: "subscription",
  failureReason: null,
  succeededAt: null,
};

describe("the result of pressing pay", () => {
  it("names one screen for each answer", () => {
    expect(resultKindOf(null)).toBe("none");
    expect(resultKindOf({ outcome: { kind: "done", payment } })).toBe("done");
    expect(resultKindOf({ outcome: { kind: "done", payment: null } })).toBe("done");
    expect(
      resultKindOf({ outcome: { kind: "refunded", payment: { ...payment, status: "refunded" } } }),
    ).toBe("refunded");
    expect(resultKindOf({ outcome: { kind: "unavailable", method: "embedded" } })).toBe(
      "unavailable",
    );
    expect(resultKindOf({ outcome: { kind: "failed", reason: "card_declined", payment } })).toBe(
      "failed",
    );
    expect(resultKindOf({ outcome: { kind: "unknown", reference: "PAY-ABCD1234" } })).toBe(
      "unknown",
    );
    // The 409 without a code reads like unknown: do not pay again
    expect(resultKindOf({ blocked: true })).toBe("blocked");
    expect(resultKindOf({ trialUnavailable: true })).toBe("trialUnavailable");
    expect(resultKindOf({ lost: true, view: { kind: "unavailable" } })).toBe("lost");
    expect(resultKindOf({ view: { kind: "refused" } })).toBe("error");
  });

  it("keeps the button only where the person can try again", () => {
    for (const kind of ["none", "failed", "error", "lost", "unavailable"] as const)
      expect(formStays(kind)).toBe(true);
    for (const kind of [
      "done",
      "refunded",
      "redirect",
      "unknown",
      "blocked",
      "waiting",
      "trialUnavailable",
    ] as const)
      expect(formStays(kind)).toBe(false);
  });
});
