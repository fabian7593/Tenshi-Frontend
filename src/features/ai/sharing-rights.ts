import { can, hasModule, type SessionContext } from "@/lib/session";
import type { PieceState } from "./rules";
import type { ChatSharing } from "./sharing-rules";

/**
 * What a person finds of sharing in the chat: nothing while it is off (`GET /ai/features`) or outside a company (there
 * is nobody to share with); with a plan that does not include it, why. The backend decides again on every call.
 */
export function sharingOf(
  context: SessionContext,
  piece: PieceState | undefined,
  /** There are credits here (`hasWallet`). */
  paid: boolean,
): Omit<ChatSharing, "withMe"> | null {
  const company = context.organization;
  if (piece === undefined || piece === "off" || company === null) return null;
  return {
    piece,
    company: { id: company.id, name: company.name },
    canShare: can(context, "ai.update"),
    plansHref:
      hasModule(context, "billing") && can(context, "organization.billing")
        ? "/billing/plans"
        : null,
    paid,
  };
}
