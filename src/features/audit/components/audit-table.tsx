"use client";

import { ScrollText } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, DataTable, Dialog, Fold, type DataColumn, type DataFilter } from "@/components/ui";
import type { TableState } from "@/lib/table";
import type { AuditPerson, AuditRow } from "../dal/audit";
import { AUDIT_TABLE, AUDIT_TOPICS } from "../schemas";
import { actionInWords } from "../words";
import { AuditDates } from "./audit-dates";

/** The log of what happened, in sentences: when, who, what and on whom. The names of the events stay folded. */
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
  const [open, setOpen] = useState<AuditRow | null>(null);
  const when = (row: AuditRow) =>
    format.dateTime(new Date(row.at), { dateStyle: "medium", timeStyle: "short" });
  const nameOf = (person: AuditPerson) => (person.name === "" ? person.email : person.name);
  const who = (row: AuditRow) =>
    row.actor === null ? t(row.actorGone ? "gone" : "nobody") : nameOf(row.actor);
  const what = (row: AuditRow) => actionInWords(t, row);
  /** The rest of the sentence: why, on whom, with which role, in which company. */
  const rest = (row: AuditRow) =>
    [
      row.reason !== "" && t.has(`reasons.${row.reason}`) ? t(`reasons.${row.reason}`) : "",
      row.about === null ? "" : nameOf(row.about),
      row.role === "" ? "" : t("role", { role: row.role }),
      row.company,
    ]
      .filter((part) => part !== "")
      .join(" · ");

  const columns: DataColumn<AuditRow>[] = [
    {
      id: "what",
      header: t("columns.what"),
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
          <span className="font-semibold">{what(row)}</span>
          {rest(row) === "" ? null : (
            <span className="break-words text-[13px] text-muted">{rest(row)}</span>
          )}
        </button>
      ),
    },
    {
      id: "actor",
      header: t("columns.actor"),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="break-words">{who(row)}</span>
          {row.actor === null || row.actor.name === "" ? null : (
            <span className="break-all text-[13px] text-muted">{row.actor.email}</span>
          )}
        </span>
      ),
    },
    { id: "when", header: t("columns.when"), sortKey: "created_date", cell: when },
  ];
  const filters: DataFilter[] = [
    {
      id: "topic",
      label: t("topic"),
      options: AUDIT_TOPICS.map((value) => ({ value, label: t(`topics.${value}`) })),
    },
  ];
  const facts =
    open === null
      ? []
      : [
          [
            t("columns.when"),
            format.dateTime(new Date(open.at), { dateStyle: "full", timeStyle: "medium" }),
          ],
          [
            t("columns.actor"),
            open.actor === null ? who(open) : `${nameOf(open.actor)} (${open.actor.email})`,
          ],
          [t("details"), rest(open)],
          [t("ip"), open.ip],
        ].filter(([, value]) => value !== "");
  const technical =
    open === null
      ? []
      : [
          [t("technical.action"), open.action],
          [t("technical.on"), `${open.entity} ${open.entityId}`.trim()],
          [t("technical.request"), open.requestId],
        ].filter(([, value]) => value !== "");
  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={AUDIT_TABLE}
        rowId={(row) => row.id}
        rowLabel={what}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        empty={{ icon: ScrollText, title: t("empty.title"), description: t("empty.body") }}
        toolbar={<AuditDates state={state} />}
      />
      <Dialog
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpen(null);
        }}
        title={open === null ? "" : what(open)}
        footer={
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(null);
            }}
          >
            {t("close")}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <dl className="m-0 flex flex-col gap-3">
            {facts.map(([name, value]) => (
              <div key={name} className="flex flex-col">
                <dt className="text-[13px] text-muted">{name}</dt>
                <dd className="m-0 break-words text-sm">{value}</dd>
              </div>
            ))}
          </dl>
          <Fold title={t("technical.title")}>
            <dl className="m-0 flex flex-col gap-2 text-[13px]">
              {technical.map(([name, value]) => (
                <div key={name}>
                  <dt className="text-muted">{name}</dt>
                  <dd className="m-0 break-all font-mono">{value}</dd>
                </div>
              ))}
            </dl>
            {open === null || open.changes === "" ? null : (
              <pre
                aria-label={t("technical.changes")}
                className="mb-0 mt-3 whitespace-pre-wrap break-all rounded-md bg-surface-2 p-3 text-[12px]"
              >
                {open.changes}
              </pre>
            )}
          </Fold>
        </div>
      </Dialog>
    </>
  );
}
