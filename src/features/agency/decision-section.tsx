import { getTranslations } from "next-intl/server";
import { can } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { AgencyAccessCard } from "./components/agency-access-card";
import { getAgencyAccess } from "./dal/access";
import { listTeamRoles } from "./dal/team";
import { collaboratorRoleOptions } from "./rules";

/**
 * The card of the client in the company settings: the agency that handed the space over and what the client decides.
 * It asks the backend only where the app has client spaces on and the person may hand the company over
 * (`organization.transfer`); a company that no agency handed over answers 404 and shows nothing.
 */
export async function AgencyDecisionSection() {
  const { session, context } = await requireContext();
  const saas = await loadSaas();
  if (
    !saas.subAccounts ||
    !can(context, "organization.transfer") ||
    context.organization?.kind !== "standard"
  )
    return null;
  const [access, roles, t] = await Promise.all([
    getAgencyAccess(session),
    listTeamRoles(session),
    getTranslations("agency.decision"),
  ]);
  if (!access.ok || !roles.ok) return null;
  return (
    <section
      aria-labelledby="settings-agency"
      className="flex flex-col gap-3"
      data-testid="agency-section"
    >
      <h2 id="settings-agency" className="m-0 font-display text-lg font-semibold">
        {t("title")}
      </h2>
      <AgencyAccessCard
        access={access.value}
        roles={collaboratorRoleOptions(roles.value, { level: context.role.level })}
      />
    </section>
  );
}
