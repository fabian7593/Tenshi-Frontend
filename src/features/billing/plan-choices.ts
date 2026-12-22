import "server-only";
import { getLocale } from "next-intl/server";
import { inLanguage } from "@/lib/i18n/translations";
import { can, type SessionContext } from "@/lib/session/context";
import type { SessionData } from "@/lib/session/payload";
import type { PlanChoice } from "./components/admin-dialogs";
import { listPlans, loadPublicPlans } from "./dal/plans";

/**
 * The plans a platform person can pick in the dialogs of the subscriptions (give, change) and filter the list by. With
 * the permission to read the plans it is every plan on sale (also the private ones, which a gift may use); without it,
 * the public ones. Archived plans are never offered: nobody can be moved to a plan that is not sold. The backend is asked
 * for the plans on sale only: a platform that archived many plans still finds the new ones in the first page. Each one is
 * named in the language of who reads, as the public list already is.
 */
export async function loadPlanChoices(
  session: SessionData,
  context: SessionContext,
): Promise<PlanChoice[]> {
  if (can(context, "plan.get_all")) {
    const locale = await getLocale();
    const all = await listPlans(session, { size: 100, status: "active" });
    if (all.ok)
      return all.value.rows
        .filter((plan) => plan.status === "active")
        .map((plan) => ({
          code: plan.code,
          name: inLanguage(plan.name, plan.translations, locale),
        }));
  }
  const publicPlans = await loadPublicPlans();
  return publicPlans.ok
    ? publicPlans.value.plans.map((plan) => ({ code: plan.code, name: plan.name }))
    : [];
}
