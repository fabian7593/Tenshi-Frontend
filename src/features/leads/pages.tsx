import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { LeadsTable } from "./components/leads-table";
import { listLeads } from "./dal/leads";
import { LEADS_TABLE } from "./schemas";

const HREF = "/platform/leads";

/** `/platform/leads`: who wrote from the landing, and what the team did about it. */
export async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("leads");
  const state = parseTableState(await searchParams, LEADS_TABLE);
  const list = await listLeads(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <LeadsTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        can={{
          update: can(access.context, "lead.update"),
          delete: can(access.context, "lead.delete"),
        }}
        error={!list.ok}
      />
    </>
  );
}
