import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, LoadError } from "@/components/ui";
import { can } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { InviteHelp } from "./components/invite-help";
import { RulesTable } from "./components/rules-table";
import { listRules } from "./dal/access";
import { listTeamRoles } from "./dal/team";
import { agencyRoleOptions, clientRoleOptions, isAgency, isMissing } from "./rules";

/**
 * `/org/team-access`: for each role of the agency, the role it gets in the client spaces and whether that covers all
 * of them or only the assigned ones. Only agencies have it (404 elsewhere). Reading needs `organization.client_read`,
 * changing `organization.client_manage`; the backend checks the level again.
 */
export async function TeamAccessPage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !isAgency(context, saas)) notFound();
  const access = await openPage("/org/team-access");
  if (access === null) return <NoAccess />;
  const [t, rules, roles] = await Promise.all([
    getTranslations("agency.rules"),
    listRules(access.session),
    listTeamRoles(access.session),
  ]);
  if (!rules.ok && isMissing(rules.error)) notFound();
  const actor = { level: context.role.level, owner: context.role.systemKey === "owner" };
  return (
    <OrgFrame href="/org/team-access" context={context}>
      <InviteHelp />
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <p className="m-0 text-sm text-muted">{t("description")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="m-0 text-sm">{t("explain")}</p>
          {rules.ok && roles.ok ? (
            <RulesTable
              agencyRoles={agencyRoleOptions(roles.value, actor)}
              clientRoles={clientRoleOptions(roles.value, actor)}
              rules={rules.value}
              canEdit={can(context, "organization.client_manage")}
            />
          ) : (
            <LoadError />
          )}
        </CardContent>
      </Card>
    </OrgFrame>
  );
}
