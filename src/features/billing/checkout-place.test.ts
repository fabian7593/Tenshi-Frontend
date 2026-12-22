import { describe, expect, it } from "vitest";
import { checkoutPlace } from "./checkout-place";

describe("checkoutPlace", () => {
  it("puts the checkout of a pack of credits under Credits, not under Subscription", () => {
    expect(checkoutPlace({ kind: "pack" })).toEqual({ back: "/credits", section: "/credits" });
  });

  it("keeps the checkout of a plan under Subscription, and leads back where it was chosen", () => {
    expect(checkoutPlace({ kind: "buy" })).toEqual({ back: "/billing/plans", section: "/billing" });
    expect(checkoutPlace({ kind: "renew" })).toEqual({ back: "/billing", section: "/billing" });
    expect(checkoutPlace({ kind: "seats", from: "invitations" })).toEqual({
      back: "/org/invitations",
      section: "/billing",
    });
  });
});
