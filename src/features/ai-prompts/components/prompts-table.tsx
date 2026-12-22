"use client";

import { Plus, ScrollText } from "lucide-react";
import { useTimeZone, useTranslations } from "next-intl";
import { useState } from "react";
import { Badge, Button, DataTable, type DataColumn } from "@/components/ui";
import { useBrowserZone } from "@/lib/i18n/browser-zone";
import { useMoment } from "@/lib/i18n/use-moment";
import Link from "@/components/ui/link";
import { dayIn } from "@/lib/i18n/day";
import type { TableState } from "@/lib/table";
import { promptHref } from "../nav";
import { daysBetween, PROMPTS_TABLE, type PromptLine, type PromptTest } from "../rules";
import { PromptDialog } from "./prompt-dialog";

/** P18, the prompts of the AI: which version answers, which one is on trial and when each one changed. */
export function PromptsTable({
  rows,
  total,
  state,
  error,
  mayCreate,
  now,
}: {
  rows: readonly PromptLine[];
  total: number;
  state: TableState;
  error: boolean;
  mayCreate: boolean;
  /** The moment the server drew the page: "today" is said from it. */
  now: string;
}) {
  const t = useTranslations("aiPrompts.list");
  const moment = useMoment();
  const appZone = useTimeZone() ?? "UTC";
  const zone = useBrowserZone() ?? appZone;
  const [creating, setCreating] = useState(false);

  const changed = (at: string): string => {
    const days = daysBetween(dayIn(at, zone), dayIn(now, zone));
    if (days === 0) return t("today");
    if (days === 1) return t("yesterday");
    return moment(at, { dateStyle: "medium" });
  };
  const testText = ({ version, percent }: PromptTest): string =>
    percent === null ? t("testGroup", { version }) : t("testShare", { version, percent });

  const columns: DataColumn<PromptLine>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <span className="flex min-w-0 flex-col gap-0.5 whitespace-normal">
          <Link href={promptHref(row.key)} className="font-semibold">
            {row.name}
          </Link>
          {row.about === "" ? null : (
            <span className="line-clamp-2 text-[13px] font-normal text-muted">{row.about}</span>
          )}
        </span>
      ),
    },
    {
      id: "active",
      header: t("columns.active"),
      priority: 1,
      cell: (row) =>
        row.active === null ? (
          <Badge tone="warning">{t("none")}</Badge>
        ) : (
          t("version", { version: row.active })
        ),
    },
    {
      id: "test",
      header: t("columns.test"),
      priority: 1,
      cell: (row) =>
        row.test === null ? (
          <span className="text-muted">
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t("noTest")}</span>
          </span>
        ) : (
          <Badge tone="accent">{testText(row.test)}</Badge>
        ),
    },
    {
      id: "changed",
      header: t("columns.changed"),
      sortKey: "changed",
      priority: 2,
      cell: (row) => changed(row.changedAt),
    },
  ];
  const add = mayCreate ? (
    <Button
      variant="primary"
      onClick={() => {
        setCreating(true);
      }}
      data-testid="prompt-new"
    >
      <Plus aria-hidden="true" />
      {t("new")}
    </Button>
  ) : null;

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={PROMPTS_TABLE}
        rowId={(row) => row.key}
        rowLabel={(row) => row.name}
        columns={columns}
        searchPlaceholder={t("search")}
        error={error}
        toolbar={add}
        empty={{ icon: ScrollText, title: t("empty.title"), description: t("empty.body") }}
      />
      {mayCreate ? <PromptDialog open={creating} onOpenChange={setCreating} /> : null}
    </>
  );
}
