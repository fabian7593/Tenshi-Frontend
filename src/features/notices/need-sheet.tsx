import { loadBilling, requireFrameContext } from "@/features/auth/server";
import { SeatOffer } from "@/features/billing";
import { canManageBilling } from "@/features/billing/server";
import { hasWallet } from "@/features/credits/server";
import { can, hasModule } from "@/lib/session";
import { NeedSheetHost } from "./components/need-sheet-host";

/**
 * The one sheet of a refused call (402 or a quota 429), mounted once in the shell. The server only says what the person may
 * do (buy credits: a wallet and the right to manage the billing; change plan: billing on and the same right); the sheet
 * itself opens in the browser when the client of the API leaves its note.
 */
export async function NeedSheet() {
  // Part of the frame: the gate of the terms is decided by the page
  const { context } = await requireFrameContext();
  const billing = await loadBilling();
  const manage = canManageBilling(context);
  return (
    <NeedSheetHost
      canBuyCredits={manage && hasWallet(context)}
      canChangePlan={manage && billing.available}
      canChangeCaps={
        context.tenancy === "multi" &&
        context.organization !== null &&
        hasModule(context, "ai") &&
        hasModule(context, "credits") &&
        can(context, "organization.billing")
      }
      seatOffer={<SeatOffer bare />}
    />
  );
}
