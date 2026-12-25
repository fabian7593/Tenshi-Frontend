"use client";

import { Inbox, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DropdownMenuItem,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TableState } from "@/lib/table";
import { changeLeadAction, removeLeadAction, type LeadActionResult } from "../actions/manage";
import type { LeadRow } from "../dal/leads";
import { LEADS_TABLE, LEAD_KINDS, LEAD_STATUSES, type LeadStatus } from "../schemas";
import { LeadSheet } from "./lead-sheet";

const TONES: Record<LeadStatus, "accent" | "warning" | "success" | "neutral"> = {
  new: "accent",
  contacted: "warning",
  won: "success",
  lost: "neutral",
};

/** The contacts of the landing: who wrote, what they asked for and how far the conversation got. */
export function LeadsTable({
  rows,
  total,
  state,
  can,
  error,
}: {
  rows: readonly LeadRow[];
  total: number;
  state: TableState;
  can: { update: boolean; delete: boolean };
  error?: boolean;
}) {
  const t = useTranslations("leads");
  const format = useFormatter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<LeadRow | null>(null);
  const [deleting, setDeleting] = useState<LeadRow | null>(null);
  const nameOf = (row: LeadRow) => (row.name === "" ? row.email : row.name);
  const dateOf = (row: LeadRow) =>
    format.dateTime(new Date(row.at), { dateStyle: "medium", timeStyle: "short" });

  const run = (action: () => Promise<LeadActionResult>, done: string) => {
    startTransition(async () => {
      const result = await action();
      setDeleting(null);
      if (result.ok) setOpen(null);
      toast(
        result.ok
          ? { title: done, tone: "success" }
          : { title: errors.orElse(result.backend, t("failed")), tone: "danger" },
      );
    });
  };

  const columns: DataColumn<LeadRow>[] = [
    {
      id: "who",
      header: t("columns.who"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <button
          type="button"
          className="flex min-h-6 w-full min-w-0 cursor-pointer flex-col items-start justify-center text-start"
          onClick={() => {
            setOpen(row);
          }}
        >
          <span className="max-w-full truncate font-semibold">{nameOf(row)}</span>
          {row.name === "" ? null : (
            <span className="max-w-full truncate text-[13px] font-normal text-muted">
              {row.email}
            </span>
          )}
        </button>
      ),
    },
    {
      id: "company",
      header: t("columns.company"),
      sortKey: "company",
      priority: 3,
      cell: (row) => <span className="break-words">{row.company === "" ? "—" : row.company}</span>,
    },
    {
      id: "kind",
      header: t("columns.kind"),
      sortKey: "kind",
      priority: 2,
      cell: (row) => t(`kinds.${row.kind}`),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      cell: (row) => <Badge tone={TONES[row.status]}>{t(`statuses.${row.status}`)}</Badge>,
    },
    { id: "when", header: t("columns.when"), sortKey: "created_date", cell: dateOf },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: LEAD_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
    },
    {
      id: "kind",
      label: t("columns.kind"),
      options: LEAD_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) })),
    },
  ];

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={LEADS_TABLE}
        rowId={(row) => row.id}
        rowLabel={nameOf}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        empty={{ icon: Inbox, title: t("empty.title"), description: t("empty.body") }}
        rowActions={(row) => (
          <>
            <DropdownMenuItem
              onSelect={() => {
                setOpen(row);
              }}
            >
              {t("actions.open")}
            </DropdownMenuItem>
            {can.delete ? (
              <DropdownMenuItem
                className="text-danger"
                onSelect={() => {
                  setDeleting(row);
                }}
              >
                <Trash2 aria-hidden="true" />
                {t("actions.delete")}
              </DropdownMenuItem>
            ) : null}
          </>
        )}
      />
      {open === null ? null : (
        <LeadSheet
          key={open.id}
          lead={open}
          title={nameOf(open)}
          when={dateOf(open)}
          can={can}
          pending={pending}
          onClose={() => {
            setOpen(null);
          }}
          onSave={(change) => {
            run(() => changeLeadAction({ id: open.id, ...change }), t("saved"));
          }}
          onDelete={() => {
            setDeleting(open);
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title={t("delete.title", { name: deleting === null ? "" : nameOf(deleting) })}
        description={t("delete.body")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          if (deleting !== null) run(() => removeLeadAction(deleting.id), t("deleted"));
        }}
      />
    </>
  );
}
