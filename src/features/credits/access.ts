import { hasModule, type SessionContext } from "@/lib/session/context";

/**
 * Who sees the wallet of the customer: the module `credits` must be on, and with companies one must be entered (the
 * wallet is the company's). Whoever sees it may read it; buying a pack also needs the right to manage the billing.
 */
export function hasWallet(context: SessionContext): boolean {
  return (
    hasModule(context, "credits") && (context.tenancy === "single" || context.organization !== null)
  );
}
