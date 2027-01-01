import "server-only";
import { loadBilling, loadFeatures } from "@/features/auth/server";
import { readSession } from "@/lib/session/server";
import type { PricingData } from "./components/pricing-grid";
import { loadPublicPlans } from "./dal/plans";
import { getMySubscription } from "./dal/subscription";
import { methodsOf } from "./provider-adapters";
import { canStartTrial } from "./subscription-rules";

/**
 * The public plans as their cards need them, for the price page and for the section of the landing: one reading, so both
 * say the same. `off`: the module billing is not there and nothing is sold. `error`: the backend did not answer.
 */
export async function loadPricing(): Promise<PricingData | "off" | "error"> {
  const billing = await loadBilling();
  if (!billing.available) return "off";
  const [catalog, features, session] = await Promise.all([
    loadPublicPlans(),
    loadFeatures(),
    readSession(),
  ]);
  if (!catalog.ok) return "error";
  // Free days are not promised to a customer who used them; when the backend does not say, they are not promised either
  const mine = session === null ? null : await getMySubscription(session);
  return {
    plans: catalog.value.plans,
    trialMode: billing.trialPaymentMethod,
    now: new Date().toISOString(),
    payable: methodsOf(catalog.value.providers, { savesCard: false }).length > 0,
    offersTrial: mine === null || (mine.ok && canStartTrial(mine.value)),
    // A person with a session goes to the screen that chooses the plan of the subscription
    destination: session !== null ? "plans" : features.REGISTRATION ? "register" : "sign-in",
  };
}
