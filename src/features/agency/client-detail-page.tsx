import { ArrowLeft } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Badge, InlineAlert, LoadError } from "@/components/ui";
import { can } from "@/lib/session";
import { loadBilling, loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { AssignmentsCard } from "./components/assignments-card";
import { CloseClientCard } from "./components/close-client-card";
import { EnterButton } from "./components/enter-button";
import { PauseButton, PausedBadge } from "./components/pause-client";
import { TransferCard } from "./components/transfer-card";
import { listAssignments, listPossibleOwners } from "./dal/clients";
import { findClient, listTeam, listTeamRoles } from "./dal/team";
import { assignable, isAgency, isMissing, readWorkspaceId } from "./rules";

/**
 * `/org/clients/{id}`: one client space: who of the agency is assigned to it, a way in, "Pause" or "Resume", and (for
 * the owner of the agency) the hand-over. A paused space has no way in and can also be closed. A space that was handed
 * over shows only that fact: the agency has no access to it any more.
 */
export async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const id = readWorkspaceId((await params).id);
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (id === null || context.tenancy !== "multi" || !isAgency(context, saas)) notFound();
  const access = await openPage("/org/clients");
  if (access === null) return <NoAccess />;
  const { session } = access;
  const [client, t] = await Promise.all([findClient(session, id), getTranslations("agency")]);
  if (!client.ok && isMissing(client.error)) notFound();
  if (!client.ok)
    return (
      <OrgFrame href="/org/clients" context={context}>
        <LoadError />
      </OrgFrame>
    );
  if (client.value === null) notFound();
  const row = client.value;
  const manage = can(context, "organization.client_manage");
  const paused = row.paused && row.status === "active" && !row.transferred;
  const handsOver = can(context, "organization.client_transfer") && !row.transferred;
  const [assigned, team, roles, owners, billing] = row.transferred
    ? [null, null, null, null, null]
    : await Promise.all([
        listAssignments(session, id),
        listTeam(session),
        listTeamRoles(session),
        handsOver ? listPossibleOwners(session, id) : null,
        handsOver ? loadBilling() : null,
      ]);
  const candidates =
    assigned?.ok === true && team?.ok === true && roles?.ok === true
      ? assignable(team.value, assigned.value, roles.value, context.role)
      : [];
  return (
    <OrgFrame href="/org/clients" context={context}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href="/org/clients"
            className="inline-flex items-center gap-1 text-sm text-muted underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("detail.back")}
          </Link>
          <h2 className="m-0 flex flex-wrap items-center gap-2 font-display text-xl font-semibold">
            {row.name}
            {paused ? (
              <PausedBadge reason={row.pausedReason} />
            ) : (
              <Badge tone={row.status === "active" ? "success" : "warning"}>
                {t(`clients.status.${row.status}`)}
              </Badge>
            )}
          </h2>
        </div>
        {row.transferred || row.status !== "active" ? null : (
          <div className="flex flex-wrap items-center gap-2">
            {manage ? <PauseButton id={row.id} name={row.name} paused={paused} /> : null}
            {paused ? null : <EnterButton clientId={row.id} label={t("detail.enter")} />}
          </div>
        )}
      </div>
      {paused ? (
        <InlineAlert tone="warning">
          {row.pausedReason === "plan_limit" ? t("detail.pausedPlan") : t("detail.paused")}
        </InlineAlert>
      ) : null}
      {row.transferred ? (
        <InlineAlert tone="info">{t("detail.handedOver")}</InlineAlert>
      ) : assigned?.ok === true ? (
        <>
          <AssignmentsCard
            clientId={row.id}
            clientName={row.name}
            assigned={assigned.value}
            candidates={candidates.map((item) => ({ userId: item.userId, name: item.name }))}
            canManage={manage}
          />
          {handsOver ? (
            <TransferCard
              clientId={row.id}
              clientName={row.name}
              people={owners?.ok === true ? owners.value : []}
              savedCards={billing?.paymentMethods === true}
              paused={paused}
            />
          ) : null}
          {paused && can(context, "organization.close") ? (
            <CloseClientCard clientId={row.id} clientName={row.name} />
          ) : null}
        </>
      ) : (
        <LoadError />
      )}
    </OrgFrame>
  );
}
