"use client";

import { Briefcase } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  Badge,
  DataTable,
  DropdownMenuItem,
  InlineAlert,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TableState } from "@/lib/table";
import { enterClientAction } from "../actions/clients";
import { CLIENT_TABLE } from "../rules";
import type { ClientRow } from "../schemas";

/**
 * The client spaces of the agency: name (a link to its page), state, plan, people and who pays. A covered space says
 * "Covered by {agency}"; one that pays for itself says so. "Enter" opens the space; the backend decides if the person
 * is still assigned (`403 not_member`), and the table says it in words.
 */
export function ClientsTable({
  rows,
  total,
  state,
  agencyName,
  canEnter,
  error,
  toolbar,
}: {
  rows: readonly ClientRow[];
  total: number;
  state: TableState;
  agencyName: string;
  canEnter: boolean;
  error?: boolean;
  toolbar?: React.ReactNode;
}) {
  const t = useTranslations("agency.clients");
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const enter = (id: string) => {
    startTransition(async () => {
      const result = await enterClientAction(id);
      if (result.view !== undefined) toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  const columns: DataColumn<ClientRow>[] = [
    {
      id: "name",
      header: t("columns.name"),
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link
          href={`/org/clients/${encodeURIComponent(row.id)}`}
          className="font-semibold text-text underline-offset-4 hover:underline"
          aria-label={t("open", { name: row.name })}
        >
          {row.name}
        </Link>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      card: "detail",
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={row.status === "active" ? "success" : "warning"}>
            {t(`status.${row.status}`)}
          </Badge>
          {row.transferred ? <Badge tone="neutral">{t("transferred")}</Badge> : null}
        </span>
      ),
    },
    {
      id: "plan",
      header: t("columns.plan"),
      priority: 2,
      cell: (row) => row.planName ?? "",
    },
    {
      id: "members",
      header: t("columns.members"),
      priority: 2,
      cell: (row) =>
        row.members.limit === null
          ? t("membersNoLimit", { used: row.members.used })
          : t("membersOf", { used: row.members.used, limit: row.members.limit }),
    },
    {
      id: "billing",
      header: t("columns.billing"),
      priority: 3,
      cell: (row) => (row.covered ? t("covered", { agency: agencyName }) : t("own")),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("filters.status"),
      options: (["active", "suspended", "closed"] as const).map((value) => ({
        value,
        label: t(`status.${value}`),
      })),
    },
    {
      id: "transferred",
      label: t("filters.transferred"),
      options: [
        { value: "true", label: t("filters.yes") },
        { value: "false", label: t("filters.no") },
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-3">
      <InlineAlert tone="info">{t("pageNote")}</InlineAlert>
      <DataTable
        label={t("table")}
        rows={rows}
        total={total}
        state={state}
        spec={CLIENT_TABLE}
        rowId={(row) => row.id}
        rowLabel={(row) => row.name}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        toolbar={toolbar}
        empty={{ icon: Briefcase, title: t("empty.title"), description: t("empty.body") }}
        rowActions={
          canEnter
            ? (row) =>
                row.status === "active" ? (
                  <DropdownMenuItem
                    disabled={pending}
                    onSelect={() => {
                      enter(row.id);
                    }}
                  >
                    {t("enter")}
                  </DropdownMenuItem>
                ) : null
            : undefined
        }
      />
    </div>
  );
}
