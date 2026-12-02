import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { listAudit } from "./dal/audit";
import { AuditTable } from "./components/audit-table";
import { AUDIT_TABLE } from "./schemas";

/** `/platform/audit`: the log of what happened, with filters. */
export async function AuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage("/platform/audit");
  if (access === null) return <NoAccess />;
  const t = await getTranslations("audit");
  const state = parseTableState(await searchParams, AUDIT_TABLE);
  const list = await listAudit(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/audit")}
      />
      <AuditTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
      />
    </>
  );
}
