import type { ErrorView } from "@/lib/api-error";
import type { WalletView } from "./rules";

/** What a credits action answers: done (with the wallet the backend reports, when it is an adjust) or why not, as codes. */
export type CreditsState = { ok: true; wallet?: WalletView } | { ok?: false; view: ErrorView };

/** The permissions of the platform on the credits (the backend checks them again on every call). */
export const CREDIT_PERMISSIONS = {
  packRead: "credit_pack.get_all",
  packCreate: "credit_pack.create",
  packUpdate: "credit_pack.update",
  packDelete: "credit_pack.delete",
  rateRead: "ai_credit_rate.get_all",
  rateCreate: "ai_credit_rate.create",
  rateUpdate: "ai_credit_rate.update",
  rateDelete: "ai_credit_rate.delete",
  priceRead: "credit_action_price.get_all",
  priceUpdate: "credit_action_price.update",
  walletRead: "credits.read",
  walletAdjust: "credits.adjust",
} as const;
