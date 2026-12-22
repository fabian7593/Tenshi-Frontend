"use client";

import { Plus, Users as UsersIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import Link from "@/components/ui/link";
import { useState, useTransition } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenuItem,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { languageName } from "@/lib/i18n/languages";
import type { TableState } from "@/lib/table";
import { deleteUsersAction, setStatusAction } from "../actions/users";
import type { RoleOption, UserRow } from "../dal/users";
import { USERS_TABLE, USER_STATUSES } from "../schemas";

const TONES: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  active: "success",
  pending: "warning",
  suspended: "danger",
  closed: "neutral",
};

export interface UsersTableProps {
  rows: readonly UserRow[];
  total: number;
  state: TableState;
  roles: readonly RoleOption[];
  can: { create: boolean; update: boolean; delete: boolean };
  error?: boolean;
}

type Pending = { ids: readonly string[]; label: string } | null;

/** The users table of the platform: the standard `DataTable` with its filters, row actions and bulk actions. */
export function UsersTable({ rows, total, state, roles, can, error }: UsersTableProps) {
  const t = useTranslations("users");
  const errors = useErrorText();
  const status = useTranslations("users.status");
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<Pending>(null);
  const [stopping, setStopping] = useState<Pending>(null);
  /** The ones the person may change: never their own account nor somebody at their level or above. */
  const manageable = (ids: readonly string[]) =>
    ids.filter((id) => rows.find((row) => row.id === id)?.canManage === true);
  const nameOf = (row: UserRow) => (row.fullName === "" ? row.email : row.fullName);

  const run = (
    action: () => Promise<{ ok?: boolean; backend?: ErrorView; error?: string }>,
    done: string,
  ) => {
    startTransition(async () => {
      const result = await action();
      setDeleting(null);
      toast(
        result.ok === true
          ? { title: done, tone: "success" }
          : { title: errors.orElse(result.backend, t("failed")), tone: "danger" },
      );
    });
  };

  const columns: DataColumn<UserRow>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "first_name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <Link href={`/platform/users/${row.id}`} className="truncate font-semibold">
            {row.fullName === "" ? row.email : row.fullName}
          </Link>
          <span className="truncate text-[13px] text-muted">{row.email}</span>
        </div>
      ),
    },
    {
      id: "role",
      header: t("columns.role"),
      sortKey: "role_code",
      cell: (row) => (
        <Badge tone="violet">{row.roleName === "" ? t("noRole") : row.roleName}</Badge>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "account_status",
      cell: (row) => (
        <Badge tone={TONES[row.status] ?? "neutral"}>
          {USER_STATUSES.some((value) => value === row.status) ? status(row.status) : row.status}
        </Badge>
      ),
    },
    {
      id: "language",
      header: t("columns.language"),
      priority: 3,
      cell: (row) => <span lang={row.language || undefined}>{languageName(row.language)}</span>,
    },
  ];
  const filters: DataFilter[] = [
    // Without the permission to see the roles there is no list to choose from
    ...(roles.length === 0
      ? []
      : [
          {
            id: "role_code",
            label: t("columns.role"),
            options: roles.map((role) => ({ value: role.code, label: role.name })),
          },
        ]),
    {
      id: "account_status",
      label: t("columns.status"),
      options: USER_STATUSES.map((value) => ({ value, label: status(value) })),
    },
  ];

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={USERS_TABLE}
        rowId={(row) => row.id}
        rowLabel={(row) => (row.fullName === "" ? row.email : row.fullName)}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        selectable={can.update || can.delete}
        error={error}
        empty={{
          icon: UsersIcon,
          title: t("empty.title"),
          description: t("empty.body"),
          action: can.create ? (
            <Button asChild variant="primary">
              <Link href="/platform/users/new">{t("new")}</Link>
            </Button>
          ) : undefined,
        }}
        toolbar={
          can.create ? (
            <Button asChild variant="primary">
              <Link href="/platform/users/new">
                <Plus aria-hidden="true" />
                {t("new")}
              </Link>
            </Button>
          ) : undefined
        }
        rowActions={(row) => (
          <>
            <DropdownMenuItem asChild>
              <Link href={`/platform/users/${row.id}`}>{t("actions.open")}</Link>
            </DropdownMenuItem>
            {can.update && row.canManage ? (
              <DropdownMenuItem
                onSelect={() => {
                  if (row.status === "active") setStopping({ ids: [row.id], label: nameOf(row) });
                  else run(() => setStatusAction([row.id], true), t("activated"));
                }}
              >
                {row.status === "active" ? t("actions.deactivate") : t("actions.activate")}
              </DropdownMenuItem>
            ) : null}
            {can.delete && row.canManage ? (
              <DropdownMenuItem
                danger
                onSelect={() => {
                  setDeleting({ ids: [row.id], label: row.email });
                }}
              >
                {t("actions.delete")}
              </DropdownMenuItem>
            ) : null}
          </>
        )}
        bulkActions={(selected, clear) => {
          const ids = manageable(selected);
          if (ids.length === 0)
            return <span className="text-sm text-muted">{t("notManageable")}</span>;
          return (
            <>
              {can.update ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      run(() => setStatusAction(ids, true), t("activated"));
                      clear();
                    }}
                  >
                    {t("actions.activate")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      setStopping({
                        ids,
                        label: rows
                          .filter((row) => ids.includes(row.id))
                          .map(nameOf)
                          .join(", "),
                      });
                      clear();
                    }}
                  >
                    {t("actions.deactivate")}
                  </Button>
                </>
              ) : null}
              {can.delete ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setDeleting({ ids, label: String(ids.length) });
                  }}
                >
                  {t("actions.delete")}
                </Button>
              ) : null}
            </>
          );
        }}
      />
      <ConfirmDialog
        open={stopping !== null}
        onOpenChange={(open) => {
          if (!open) setStopping(null);
        }}
        title={t("stop.title", { count: stopping?.ids.length ?? 0, name: stopping?.label ?? "" })}
        description={t("stop.body")}
        confirmLabel={t("actions.deactivate")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          const target = stopping;
          if (target === null) return;
          setStopping(null);
          run(() => setStatusAction(target.ids, false), t("deactivated"));
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("delete.title", { count: deleting?.ids.length ?? 0 })}
        description={t("delete.body")}
        confirmText={deleting?.label ?? ""}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          if (deleting !== null) run(() => deleteUsersAction(deleting.ids), t("deleted"));
        }}
      />
    </>
  );
}
