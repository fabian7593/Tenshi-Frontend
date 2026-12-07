import "server-only";
import type { SessionContext } from "@/lib/session";
import { can } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import type { PlanChoice } from "./components/admin-dialogs";
import { listPlans, loadPublicPlans } from "./dal/plans";

/**
 * The plans a platform person can pick in the dialogs of the subscriptions (give, change) and filter the list by. With
 * the permission to read the plans it is every plan on sale (also the private ones, which a gift may use); without it,
 * the public ones. Archived plans are never offered: nobody can be moved to a plan that is not sold.
 */
export async function loadPlanChoices(
  session: SessionData,
  context: SessionContext,
): Promise<PlanChoice[]> {
  if (can(context, "plan.get_all")) {
    const all = await listPlans(session, { size: 100 });
    if (all.ok)
      return all.value.rows
        .filter((plan) => plan.status === "active")
        .map((plan) => ({ code: plan.code, name: plan.name }));
  }
  const publicPlans = await loadPublicPlans();
  return publicPlans.ok
    ? publicPlans.value.plans.map((plan) => ({ code: plan.code, name: plan.name }))
    : [];
}
