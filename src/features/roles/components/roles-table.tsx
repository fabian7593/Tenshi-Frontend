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
  companies = false,
  error,
}: {
  rows: readonly Role[];
  total: number;
  state: TableState;
  canManage: boolean;
  /** With companies, the roles of their people say so. */
  companies?: boolean;
  error?: boolean;
}) {
  const t = useTranslations("roles");
  const errors = useErrorText();
  const [deleting, setDeleting] = useState<Role | null>(null);
  const [pending, startTransition] = useTransition();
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
          {row.description === "" ? null : (
            <span className="line-clamp-2 max-w-[52ch] text-[13px] text-muted">
              {row.description}
            </span>
          )}
        </div>
      ),
    },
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
          {companies && (row.systemKey === "admin" || row.systemKey === "owner") ? (
            <Badge tone="violet">{t("ofCompanies")}</Badge>
          ) : null}
          {row.systemKey === null ? null : <Badge>{t("system")}</Badge>}
        </span>
      ),
    },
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
        confirmText={deleting?.name ?? ""}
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
