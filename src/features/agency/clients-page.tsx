import { Briefcase } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { can } from "@/lib/session";
import { parseTableState, type SearchParams } from "@/lib/table";
import { loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { EmptyState, LoadError } from "@/components/ui";
import { createClientAction } from "./actions/clients";
import { ClientsTable } from "./components/clients-table";
import { CreateClient } from "./components/create-client";
import { InviteHelp } from "./components/invite-help";
import { ClientsOverview } from "./components/overview";
import { loadClients, loadEveryClient } from "./dal/clients";
import { CLIENT_TABLE, filterClients, isAgency, isMissing } from "./rules";

/**
 * `/org/clients`: the numbers over every client space, the list with its search, and "New client". It exists only in an
 * agency (the app has client spaces on and the backend says the company is one): anywhere else it is a 404.
 */
export async function ClientsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !isAgency(context, saas)) notFound();
  const access = await openPage("/org/clients");
  if (access === null) return <NoAccess />;
  const organization = context.organization;
  if (organization === null) return <NoAccess />;
  const state = parseTableState(await searchParams, CLIENT_TABLE);
  const filter = {
    q: state.q,
    status: state.filters.status,
    transferred: state.filters.transferred,
  };
  const filtering =
    state.q !== "" || filter.status !== undefined || filter.transferred !== undefined;
  const loaded = await (filtering
    ? loadEveryClient(access.session)
    : loadClients(access.session, { page: state.page, size: state.size }));
  if (!loaded.ok && isMissing(loaded.error)) notFound();
  if (!loaded.ok)
    return (
      <OrgFrame href="/org/clients" context={context}>
        <LoadError />
      </OrgFrame>
    );
  const found = filterClients(loaded.value.rows, filter);
  const start = (state.page - 1) * state.size;
  const t = await getTranslations("agency.clients");
  const create = can(context, "organization.client_manage") ? (
    <CreateClient agencyName={organization.name} action={createClientAction} />
  ) : null;
  // With no client there is nothing to count, search or filter: only what a client space is for, and the button
  if (!filtering && loaded.value.total === 0)
    return (
      <OrgFrame href="/org/clients" context={context}>
        <EmptyState
          icon={Briefcase}
          title={t("empty.title")}
          description={t("empty.body")}
          action={create}
        />
      </OrgFrame>
    );
  return (
    <OrgFrame href="/org/clients" context={context}>
      <InviteHelp />
      <ClientsOverview totals={loaded.value.totals} />
      <ClientsTable
        rows={filtering ? found.slice(start, start + state.size) : found}
        total={filtering ? found.length : loaded.value.total}
        state={state}
        agencyName={organization.name}
        canEnter
        canManage={can(context, "organization.client_manage")}
        toolbar={create}
      />
    </OrgFrame>
  );
}
