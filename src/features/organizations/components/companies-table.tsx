"use client";

import { Building2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import {
  Badge,
  DataTable,
  DropdownMenuItem,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { KindBadge } from "@/components/shell/company-parts";
import type { TableState } from "@/lib/table";
import {
  COMPANIES_TABLE,
  COMPANY_KINDS,
  COMPANY_STATUSES,
  type CompanyStatus,
} from "../console-rules";
import type { CompanyRow } from "../dal/console";

const TONES: Record<CompanyStatus, "success" | "warning" | "neutral"> = {
  active: "success",
  suspended: "warning",
  closed: "neutral",
};

/**
 * The status of a company as a badge; a scheduled closing adds a second one with the last day, and a client space its
 * agency paused says "Paused".
 */
export function CompanyStatusBadges({ company }: { company: CompanyRow }) {
  const t = useTranslations("organizations.console");
  const format = useFormatter();
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {company.paused && company.status === "active" ? (
        <Badge tone="neutral" data-testid="company-paused">
          {t("status.paused")}
        </Badge>
      ) : (
        <Badge tone={TONES[company.status]}>{t(`status.${company.status}`)}</Badge>
      )}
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

/**
 * The kind of a company in the console: the same mark as the switcher, and "Standard" in words (here it is a column).
 * A client says its agency whole: the switcher cuts a long name to fit its menu, a column has room to wrap it.
 */
export function CompanyKind({ company }: { company: Pick<CompanyRow, "kind" | "agencyName"> }) {
  const t = useTranslations("organizations.console");
  const kinds = useTranslations("shell.company.kind");
  const agency = company.agencyName?.trim() ?? "";
  if (company.kind === "standard")
    return <span className="text-sm text-muted">{t("kind.standard")}</span>;
  if (company.kind === "client")
    return (
      <Badge
        tone="neutral"
        className="h-auto py-0.5 text-left whitespace-normal"
        data-testid="kind-badge"
        data-kind="client"
      >
        {agency === "" ? kinds("client") : kinds("clientOf", { agency })}
      </Badge>
    );
  return <KindBadge organization={company} />;
}

/** The oldest owner of a company: name and email, and "+N" when it has more owners. */
export function OwnerCell({ company }: { company: CompanyRow }) {
  const t = useTranslations("organizations.console");
  if (company.owner === null) return <span className="text-sm text-muted">{t("noOwner")}</span>;
  const more = company.ownersCount - 1;
  return (
    // Blocks, not a flex row: both lines follow the side of the cell (start in a table, end in the cards of a phone)
    <span className="block min-w-0" data-testid="company-owner">
      <span className="block break-words">
        <span className="font-medium">
          {company.owner.name.trim() === "" ? company.owner.email : company.owner.name}
        </span>
        {more > 0 ? (
          <Badge
            tone="neutral"
            className="ms-1.5 align-middle"
            title={t("moreOwners", { count: more })}
          >
            +{more}
          </Badge>
        ) : null}
      </span>
      {company.owner.name.trim() === "" ? null : (
        <span className="block truncate text-xs text-muted">{company.owner.email}</span>
      )}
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
      id: "owner",
      header: t("columns.owner"),
      card: "detail",
      cell: (row) => <OwnerCell company={row} />,
    },
    {
      id: "kind",
      header: t("columns.kind"),
      priority: 2,
      cell: (row) => <CompanyKind company={row} />,
    },
    {
      id: "plan",
      header: t("columns.plan"),
      priority: 3,
      cell: (row) => (
        <span className="block min-w-0">
          <span className="block break-words">{row.planName ?? t("noPlan")}</span>
          {row.coveredBy === null ? null : (
            <span className="block text-xs break-words text-muted">
              {t("covered", { agency: row.coveredBy })}
            </span>
          )}
        </span>
      ),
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
    {
      id: "kind",
      label: t("columns.kind"),
      options: COMPANY_KINDS.map((value) => ({ value, label: t(`kind.${value}`) })),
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
