"use client";

import { ScrollText } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, DataTable, type DataColumn, type DataFilter } from "@/components/ui";
import type { TableState } from "@/lib/table";
import type { AuditRow } from "../dal/audit";
import { AUDIT_TABLE } from "../schemas";
import { AuditDates } from "./audit-dates";

/** The audit log with the standard table. Read only. */
export function AuditTable({
  rows,
  total,
  state,
  error,
}: {
  rows: readonly AuditRow[];
  total: number;
  state: TableState;
  error?: boolean;
}) {
  const t = useTranslations("audit");
  const format = useFormatter();
  const columns: DataColumn<AuditRow>[] = [
    {
      id: "when",
      header: t("columns.when"),
      sortKey: "created_date",
      fixed: true,
      card: "title",
      cell: (row) =>
        format.dateTime(new Date(row.at), { dateStyle: "medium", timeStyle: "medium" }),
    },
    {
      id: "action",
      header: t("columns.action"),
      sortKey: "action",
      cell: (row) => <span className="font-mono text-[13px]">{row.action}</span>,
    },
    {
      id: "entity",
      header: t("columns.entity"),
      sortKey: "entity",
      priority: 2,
      cell: (row) => (row.entity === "" ? "" : `${row.entity} ${row.entityId}`.trim()),
    },
    {
      id: "actor",
      header: t("columns.actor"),
      sortKey: "actor_id",
      priority: 3,
      cell: (row) => <span title={row.actor}>{row.actor.slice(0, 8)}</span>,
    },
    {
      id: "security",
      header: t("columns.security"),
      priority: 2,
      cell: (row) => (row.security ? <Badge tone="warning">{t("security")}</Badge> : null),
    },
    { id: "ip", header: t("columns.ip"), priority: 4, cell: (row) => row.ip },
  ];
  const filters: DataFilter[] = [
    {
      id: "security",
      label: t("security"),
      options: [
        { value: "true", label: t("yes") },
        { value: "false", label: t("no") },
      ],
    },
  ];
  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={AUDIT_TABLE}
      rowId={(row) => row.id}
      rowLabel={(row) => row.action}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      empty={{ icon: ScrollText, title: t("empty.title"), description: t("empty.body") }}
      toolbar={<AuditDates state={state} />}
    />
  );
}
