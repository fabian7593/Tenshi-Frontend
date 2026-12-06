"use client";

import { Building2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import {
  Badge,
  DataTable,
  DropdownMenuItem,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import type { TableState } from "@/lib/table";
import { COMPANIES_TABLE, COMPANY_STATUSES, type CompanyStatus } from "../console-rules";
import type { CompanyRow } from "../dal/console";

const TONES: Record<CompanyStatus, "success" | "warning" | "neutral"> = {
  active: "success",
  suspended: "warning",
  closed: "neutral",
};

/** The status of a company as a badge; a scheduled closing adds a second one with the last day. */
export function CompanyStatusBadges({ company }: { company: CompanyRow }) {
  const t = useTranslations("organizations.console");
  const format = useFormatter();
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={TONES[company.status]}>{t(`status.${company.status}`)}</Badge>
      {company.closingAt !== null && company.status !== "closed" ? (
        <Badge tone="warning">
          {t("status.closingOn", {
            date: format.dateTime(new Date(company.closingAt), { dateStyle: "medium" }),
          })}
        </Badge>
      ) : null}
    </span>
  );
}

/** The list of the companies of the platform: search, status filter, and a row that opens the company. */
export function CompaniesTable({
  rows,
  total,
  state,
  error,
}: {
  rows: readonly CompanyRow[];
  total: number;
  state: TableState;
  error?: boolean;
}) {
  const t = useTranslations("organizations.console");
  const columns: DataColumn<CompanyRow>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link href={`/platform/organizations/${row.id}`} className="truncate font-semibold">
          {row.name}
        </Link>
      ),
    },
    {
      id: "plan",
      header: t("columns.plan"),
      priority: 2,
      cell: (row) => row.planName ?? t("noPlan"),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      priority: 1,
      cell: (row) => <CompanyStatusBadges company={row} />,
    },
    {
      id: "members",
      header: t("columns.members"),
      priority: 3,
      cell: (row) => row.members,
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: COMPANY_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })),
    },
  ];
  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={COMPANIES_TABLE}
      rowId={(row) => row.id}
      rowLabel={(row) => row.name}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      empty={{ icon: Building2, title: t("empty.title"), description: t("empty.body") }}
      rowActions={(row) => (
        <DropdownMenuItem asChild>
          <Link href={`/platform/organizations/${row.id}`}>{t("actions.open")}</Link>
        </DropdownMenuItem>
      )}
    />
  );
}
