import type { CheckoutRequest } from "./checkout-rules";

/**
 * Where a checkout belongs: the page "Back" leads to, and the section its breadcrumb names. A pack of credits is bought
 * from Credits, so its breadcrumb says Credits (not Subscription); more seats asked from the invitations go back there.
 */
export function checkoutPlace(request: Pick<CheckoutRequest, "kind" | "from">): {
  back: string;
  section: string;
} {
  if (request.kind === "pack") return { back: "/credits", section: "/credits" };
  if (request.kind === "seats")
    return {
      back: request.from === "invitations" ? "/org/invitations" : "/billing",
      section: "/billing",
    };
  return { back: request.kind === "renew" ? "/billing" : "/billing/plans", section: "/billing" };
}
