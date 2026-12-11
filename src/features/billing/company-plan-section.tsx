import { loadSaas } from "@/features/auth/server";
import { can, hasModule, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { CompanyPlanCard } from "./components/company-plan-card";
import { getCompanySubscription } from "./dal/subscriptions-admin";
import { loadPlanChoices } from "./plan-choices";

/**
 * The card "Plan" of the page of a company in the platform console. It exists only where the module billing is on and
 * for whoever may read the subscriptions of everyone; anywhere else it draws nothing (no empty box, no dead button). The
 * console passes the session it already holds, so this reads nothing about who is asking.
 */
export async function CompanyPlanSection({
  session,
  context,
  company,
}: {
  session: SessionData;
  context: SessionContext;
  company: { id: string; name: string; coveredBy: string | null };
}) {
  if (!hasModule(context, "billing") || !can(context, "subscription.get_all")) return null;
  const [subscription, plans, saas] = await Promise.all([
    getCompanySubscription(session, company.id),
    loadPlanChoices(session, context),
    loadSaas(),
  ]);
  return (
    <CompanyPlanCard
      company={company}
      row={subscription.ok ? subscription.value : null}
      plans={plans}
      seatsOn={saas.companies && saas.seats}
      permissions={["subscription.create", "subscription.update"].filter((key) =>
        can(context, key),
      )}
    />
  );
}
