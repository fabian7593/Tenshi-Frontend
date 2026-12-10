"use client";

import { Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, DataTable, type DataColumn, type DataFilter } from "@/components/ui";
import type { TableState } from "@/lib/table";
import { CONSOLE_MEMBERS_TABLE } from "../console-rules";
import type { ConsoleMemberRow } from "../dal/console-members";
import { memberName } from "../members-rules";

const TONES = { active: "success", suspended: "warning", removed: "neutral" } as const;

/** The state of a member in the console; one paused by the plan says so (it is not a person's decision). */
function MemberState({ row }: { row: ConsoleMemberRow }) {
  const t = useTranslations("organizations.console.members");
  if (row.pausedByPlan)
    return (
      <Badge tone="neutral" data-testid="console-member-paused">
        {t("pausedByPlan")}
      </Badge>
    );
  return <Badge tone={TONES[row.status]}>{t(`status.${row.status}`)}</Badge>;
}

/**
 * The members of one company, read only (the platform never changes members from here): name, email, role, state with
 * the reason of a pause, and since when. Search and the state filter are the backend's; oldest first, paged.
 */
export function ConsoleMembersTable({
  rows,
  total,
  state,
  error,
}: {
  rows: readonly ConsoleMemberRow[];
  total: number;
  state: TableState;
  error?: boolean;
}) {
  const t = useTranslations("organizations.console.members");
  const format = useFormatter();
  const nameOf = (row: ConsoleMemberRow) => memberName(row) ?? t("deletedAccount");
  const columns: DataColumn<ConsoleMemberRow>[] = [
    {
      id: "name",
      header: t("columns.name"),
      fixed: true,
      card: "title",
      cell: (row) => <span className="font-semibold">{nameOf(row)}</span>,
    },
    {
      id: "email",
      header: t("columns.email"),
      card: "detail",
      cell: (row) => row.email ?? "",
    },
    {
      id: "role",
      header: t("columns.role"),
      priority: 2,
      cell: (row) => <Badge tone="violet">{row.roleName ?? row.roleCode}</Badge>,
    },
    {
      id: "status",
      header: t("columns.status"),
      priority: 1,
      cell: (row) => <MemberState row={row} />,
    },
    {
      id: "joined",
      header: t("columns.joined"),
      priority: 3,
      cell: (row) => format.dateTime(new Date(row.joinedAt), { dateStyle: "medium" }),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: (["active", "suspended", "removed"] as const).map((value) => ({
        value,
        label: t(`status.${value}`),
      })),
    },
  ];
  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={CONSOLE_MEMBERS_TABLE}
      rowId={(row) => row.id}
      rowLabel={nameOf}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      empty={{ icon: Users, title: t("empty.title"), description: t("empty.body") }}
    />
  );
}
