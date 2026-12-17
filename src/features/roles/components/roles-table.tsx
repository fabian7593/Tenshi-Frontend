"use client";

import { Plus, ShieldCheck } from "lucide-react";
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
import type { TableState } from "@/lib/table";
import { deleteRoleAction } from "../actions/roles";
import type { Role } from "../dal/roles";
import { ROLES_TABLE } from "../schemas";

/** The list of roles with the standard table. */
export function RolesTable({
  rows,
  total,
  state,
  canManage,
  error,
}: {
  rows: readonly Role[];
  total: number;
  state: TableState;
  canManage: boolean;
  error?: boolean;
}) {
  const t = useTranslations("roles");
  const errors = useErrorText();
  const [deleting, setDeleting] = useState<Role | null>(null);
  const [pending, startTransition] = useTransition();
  const yesNo = [
    { value: "true", label: t("yes") },
    { value: "false", label: t("no") },
  ];
  const columns: DataColumn<Role>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <Link
            href={`/platform/roles/${encodeURIComponent(row.code)}`}
            className="truncate font-semibold"
          >
            {row.name}
          </Link>
          <span className="truncate font-mono text-[12px] text-muted">{row.code}</span>
        </div>
      ),
    },
    { id: "level", header: t("columns.level"), sortKey: "level", cell: (row) => row.level },
    {
      id: "permissions",
      header: t("columns.permissions"),
      priority: 2,
      cell: (row) => (row.systemKey === "super_admin" ? t("everything") : row.permissionCount),
    },
    {
      id: "flags",
      header: t("columns.flags"),
      priority: 3,
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          {row.isPublic ? <Badge tone="accent">{t("public")}</Badge> : null}
          {row.isDefault ? <Badge tone="pink">{t("default")}</Badge> : null}
          {row.systemKey === null ? null : <Badge>{t("system")}</Badge>}
        </span>
      ),
    },
  ];
  const filters: DataFilter[] = [
    { id: "is_public", label: t("public"), options: yesNo },
    { id: "is_default", label: t("default"), options: yesNo },
  ];
  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={ROLES_TABLE}
        rowId={(row) => row.code}
        rowLabel={(row) => row.name}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        empty={{ icon: ShieldCheck, title: t("empty.title"), description: t("empty.body") }}
        toolbar={
          canManage ? (
            <Button asChild variant="primary">
              <Link href="/platform/roles/new">
                <Plus aria-hidden="true" />
                {t("new")}
              </Link>
            </Button>
          ) : undefined
        }
        rowActions={(row) => (
          <>
            <DropdownMenuItem asChild>
              <Link href={`/platform/roles/${encodeURIComponent(row.code)}`}>{t("open")}</Link>
            </DropdownMenuItem>
            {canManage && row.systemKey === null ? (
              <DropdownMenuItem
                danger
                onSelect={() => {
                  setDeleting(row);
                }}
              >
                {t("delete.action")}
              </DropdownMenuItem>
            ) : null}
          </>
        )}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("delete.title", { name: deleting?.name ?? "" })}
        description={t("delete.body")}
        confirmText={deleting?.code ?? ""}
        confirmLabel={t("delete.action")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          const target = deleting;
          if (target === null) return;
          startTransition(async () => {
            const result = await deleteRoleAction(target.code);
            setDeleting(null);
            toast(
              result.ok === true
                ? { title: t("deleted"), tone: "success" }
                : { title: errors.orElse(result.backend, t("failed")), tone: "danger" },
            );
          });
        }}
      />
    </>
  );
}
